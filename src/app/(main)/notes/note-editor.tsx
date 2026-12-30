import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MAX_BODY_LENGTH,
  MAX_TITLE_LENGTH,
  NoteText,
  SaveStatus,
} from "@/lib/note-saver";
import { cn } from "@/lib/utils";
import { ArrowLeft, Ellipsis, Trash2 } from "lucide-react";
import { ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import { Note, Saver } from "./use-note-savers";

interface NoteEditorProps {
  saver: Saver;
  /** The note on the server, or undefined before it is first saved. */
  note: Note | undefined;
  actions: ReactNode;
  /** True if the chat takes the place of the list in a medium window. */
  isListHidden: boolean;
  onClose: () => void;
  onDelete: () => void;
  onSaveCopy: () => void;
}

export function NoteEditor({
  saver,
  note,
  actions,
  isListHidden,
  onClose,
  onDelete,
  onSaveCopy,
}: NoteEditorProps) {
  const { noteId, text, status } = useSyncExternalStore(
    saver.subscribe,
    saver.getState,
    saver.getState
  );
  const paneRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Start typing at once in a new note. On a phone, opening a note hides the
    // list and the focused row with it, so move the focus here.
    const isNew = saver.getState().noteId === null;
    if (isNew) titleRef.current?.focus();
    else if (document.activeElement === document.body || isHidden(document.activeElement))
      paneRef.current?.focus();
  }, [saver]);

  const edit = (change: Partial<NoteText>) =>
    saver.change({ ...saver.getState().text, ...change });

  return (
    <article
      ref={paneRef}
      tabIndex={-1}
      aria-label={text.title.trim() || "Untitled note"}
      className="flex h-full flex-col outline-none"
    >
      <div className="flex h-14 shrink-0 items-center gap-1 px-3 md:pl-6">
        <Button
          variant="ghost"
          size="icon"
          className={cn("md:hidden", isListHidden && "md:inline-flex xl:hidden")}
          aria-label="Back to notes"
          onClick={onClose}
        >
          <ArrowLeft />
        </Button>
        <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          {getStatusText(status, note, noteId !== null)}
        </p>
        {actions}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Note actions">
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              variant="destructive"
              disabled={noteId === null && status === "saving"}
              onSelect={onDelete}
            >
              <Trash2 />
              {noteId === null ? "Discard draft" : "Delete note"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Problem
        status={status}
        text={text}
        onRetry={() => void saver.flush()}
        onLoadLatest={() => saver.loadLatest()}
        onSaveCopy={onSaveCopy}
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full max-w-2xl flex-col px-4 pt-4 md:px-6 md:pt-8">
          <textarea
            ref={titleRef}
            rows={1}
            value={text.title}
            aria-label="Title"
            placeholder="Title"
            onChange={(event) =>
              edit({ title: event.target.value.replace(/\s*\n\s*/g, " ") })
            }
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              bodyRef.current?.focus();
            }}
            className="field-sizing-content w-full resize-none bg-transparent text-3xl leading-tight font-bold outline-none placeholder:text-muted-foreground"
          />
          <textarea
            ref={bodyRef}
            value={text.body}
            aria-label="Note text"
            placeholder="Start writing"
            onChange={(event) => edit({ body: event.target.value })}
            className="mt-4 field-sizing-content min-h-64 w-full flex-1 resize-none bg-transparent pb-24 text-lg leading-relaxed outline-none placeholder:text-muted-foreground"
          />
        </div>
      </div>
    </article>
  );
}

function isHidden(element: Element | null) {
  return element instanceof HTMLElement && element.offsetParent === null;
}

function getStatusText(
  status: SaveStatus,
  note: Note | undefined,
  isCreated: boolean
) {
  switch (status) {
    case "unsaved":
    case "saving":
      return "Saving…";
    case "slow":
    case "failed":
    case "conflict":
    case "missing":
    case "tooLong":
      return "Not saved";
    case "saved":
      if (!isCreated) return "";
      if (note?.indexStatus === "pending") return "Saved. AI is catching up.";
      if (note?.indexStatus === "failed")
        return "Saved. AI can't search the latest version yet.";
      return "Saved";
  }
}

function Problem({
  status,
  text,
  onRetry,
  onLoadLatest,
  onSaveCopy,
}: {
  status: SaveStatus;
  text: NoteText;
  onRetry: () => void;
  onLoadLatest: () => void;
  onSaveCopy: () => void;
}) {
  const problem = getProblem();

  function getProblem(): { message: string; actions?: ReactNode } | null {
    switch (status) {
      case "slow":
        return {
          message:
            "Saving is taking longer than usual. Check your connection, and keep this page open.",
        };
      case "failed":
        return {
          message:
            "Your latest text is not saved. Keep this page open while we try again.",
          actions: (
            <Button variant="outline" onClick={onRetry}>
              Try now
            </Button>
          ),
        };
      case "conflict":
        return {
          message:
            "This note was changed in another tab or device, so your text here is not saved.",
          actions: (
            <>
              <Button variant="outline" onClick={onSaveCopy}>
                Save mine as a new note
              </Button>
              <Button variant="ghost" onClick={onLoadLatest}>
                Use the other version
              </Button>
            </>
          ),
        };
      case "missing":
        return {
          message:
            "This note was deleted in another tab or device. Your text is still here.",
          actions: (
            <Button variant="outline" onClick={onSaveCopy}>
              Save as a new note
            </Button>
          ),
        };
      case "tooLong":
        return {
          message:
            text.title.length > MAX_TITLE_LENGTH
              ? `The title is too long to save. Shorten it by ${countCharacters(text.title.length - MAX_TITLE_LENGTH)}.`
              : `This note is too long to save. Shorten it by ${countCharacters(text.body.length - MAX_BODY_LENGTH)}, or split it into two notes.`,
        };
      default:
        return null;
    }
  }

  return (
    <div role="alert">
      {problem && (
        <div className="mx-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md border border-input bg-muted px-4 py-3 md:mx-6">
          <p className="min-w-60 flex-1">{problem.message}</p>
          <div className="flex flex-wrap gap-2">{problem.actions}</div>
        </div>
      )}
    </div>
  );
}

function countCharacters(count: number) {
  return `${count.toLocaleString("en")} ${count === 1 ? "character" : "characters"}`;
}
