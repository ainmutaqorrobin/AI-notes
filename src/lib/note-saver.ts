import { ConvexError } from "convex/values";

export const MAX_TITLE_LENGTH = 500;
export const MAX_BODY_LENGTH = 100_000;

/** Save after a pause this long, */
const PAUSE_MS = 1_000;
/** or after this long if the person never pauses. */
const MAX_WAIT_MS = 10_000;
/** While offline a save neither works nor fails, so say so after a while. */
const SLOW_MS = 8_000;
const RETRY_DELAYS_MS = [5_000, 15_000, 30_000];

export interface NoteText {
  title: string;
  body: string;
}

export interface ServerNote<Id> extends NoteText {
  _id: Id;
  revision?: number;
}

export type SaveStatus =
  | "saved"
  | "unsaved"
  | "saving"
  /** Still trying, but it is taking long. */
  | "slow"
  /** Did not work. It is tried again automatically. */
  | "failed"
  /** The note was changed somewhere else, so saving would overwrite that. */
  | "conflict"
  /** The note was deleted somewhere else. */
  | "missing"
  | "tooLong";

export interface NoteSaverState<Id> {
  /** Null until the first save creates the note. */
  noteId: Id | null;
  text: NoteText;
  status: SaveStatus;
}

interface NoteSaverOptions<Id> {
  create: (text: NoteText) => Promise<Id>;
  update: (
    edit: NoteText & { noteId: Id; baseRevision: number }
  ) => Promise<{ revision: number }>;
  onCreated?: (noteId: Id) => void;
  /** Called when a save did not work and the text exists only in this tab. */
  onProblem?: () => void;
}

const isSame = (a: NoteText, b: NoteText) =>
  a.title === b.title && a.body === b.body;

/**
 * Holds the text of one open note and saves it.
 *
 * It lives outside the editor component, so text that is not saved yet survives
 * switching to another note.
 */
export class NoteSaver<Id extends string> {
  private state: NoteSaverState<Id>;
  private saved: NoteText;
  private revision: number;
  private latest: ServerNote<Id> | null;

  private running: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private unsavedSince: number | null = null;
  private failures = 0;
  private listeners = new Set<() => void>();

  constructor(
    note: ServerNote<Id> | null,
    private options: NoteSaverOptions<Id>,
    draft?: NoteText
  ) {
    const text = { title: note?.title ?? "", body: note?.body ?? "" };
    this.saved = text;
    this.latest = note;
    this.revision = note?.revision ?? 0;
    this.state = {
      noteId: note?._id ?? null,
      text: draft ?? text,
      status: draft ? "unsaved" : "saved",
    };
  }

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** True if closing the page now would lose text. */
  get hasUnsavedText() {
    const { noteId, text } = this.state;
    if (noteId === null && !text.title.trim() && !text.body.trim())
      return false;
    return !isSame(text, this.saved);
  }

  /** True once the server has sent this note at least once. */
  get isKnownToServer() {
    return this.latest !== null;
  }

  change(text: NoteText) {
    this.setState({ text });
    if (this.isBlocked) return;

    clearTimeout(this.timer);
    if (!this.hasUnsavedText) {
      this.unsavedSince = null;
      if (!this.running) this.setState({ status: "saved" });
      return;
    }

    const now = Date.now();
    this.unsavedSince ??= now;
    if (!this.running) this.setState({ status: "unsaved" });
    const longestWait = Math.max(0, this.unsavedSince + MAX_WAIT_MS - now);
    this.saveLater(Math.min(PAUSE_MS, longestWait));
  }

  /** Saves now. Resolves when there is nothing left to do, even if it failed. */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.running ??= this.run().finally(() => {
      this.running = null;
      this.adoptLatest();
    });
    return this.running;
  }

  /** Takes in the note as the server has it now. */
  receive(note: ServerNote<Id>) {
    this.latest = note;
    if (this.state.status === "missing") {
      // It was restored.
      this.setState({ status: "unsaved" });
      void this.flush();
    } else if (!this.running) {
      this.adoptLatest();
    }
  }

  /** Gives up the text in this tab and shows the version on the server. */
  loadLatest() {
    if (!this.latest) return;
    const { title, body, revision } = this.latest;
    clearTimeout(this.timer);
    this.saved = { title, body };
    this.revision = revision ?? 0;
    this.unsavedSince = null;
    this.setState({ text: this.saved, status: "saved" });
  }

  /** Stops saving, for a draft that is thrown away. */
  discard() {
    clearTimeout(this.timer);
    this.saved = this.state.text;
    this.setState({ status: "saved" });
  }

  private get isBlocked() {
    return this.state.status === "conflict" || this.state.status === "missing";
  }

  private adoptLatest() {
    const isNewer =
      this.latest !== null && (this.latest.revision ?? 0) > this.revision;
    // With unsaved text, keep it. The next save reports the conflict.
    if (isNewer && !this.hasUnsavedText) this.loadLatest();
  }

  private saveLater(delay: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  private async run() {
    while (this.hasUnsavedText && !this.isBlocked) {
      const { text, noteId } = this.state;
      if (
        text.title.length > MAX_TITLE_LENGTH ||
        text.body.length > MAX_BODY_LENGTH
      ) {
        this.setState({ status: "tooLong" });
        return;
      }

      this.setState({ status: "saving" });
      const slowTimer = setTimeout(
        () => this.setState({ status: "slow" }),
        SLOW_MS
      );
      this.unsavedSince = null;
      try {
        if (noteId === null) {
          const createdId = await this.options.create(text);
          this.revision = 1;
          this.saved = text;
          this.setState({ noteId: createdId });
          this.options.onCreated?.(createdId);
        } else {
          const { revision } = await this.options.update({
            ...text,
            noteId,
            baseRevision: this.revision,
          });
          this.revision = revision;
          this.saved = text;
        }
        this.failures = 0;
      } catch (error) {
        this.handleFailure(error);
        return;
      } finally {
        clearTimeout(slowTimer);
      }

      // The person is still typing, so wait for the next pause.
      if (this.hasUnsavedText && this.timer !== undefined) {
        this.setState({ status: "unsaved" });
        return;
      }
    }
    if (!this.isBlocked) this.setState({ status: "saved" });
  }

  private handleFailure(error: unknown) {
    const code = error instanceof ConvexError ? error.data?.code : undefined;
    if (code === "CONFLICT") {
      this.setState({ status: "conflict" });
    } else if (code === "NOT_FOUND") {
      this.setState({ status: "missing" });
    } else {
      this.setState({ status: "failed" });
      const delay =
        RETRY_DELAYS_MS[Math.min(this.failures, RETRY_DELAYS_MS.length - 1)];
      this.failures += 1;
      this.saveLater(delay);
    }
    this.options.onProblem?.();
  }

  private setState(change: Partial<NoteSaverState<Id>>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }
}
