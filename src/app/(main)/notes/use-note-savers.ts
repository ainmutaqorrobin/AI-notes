import { NoteSaver, NoteText } from "@/lib/note-saver";
import { useMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { Doc, Id } from "../../../../convex/_generated/dataModel";

export type Note = Doc<"notes">;
export type Saver = NoteSaver<Id<"notes">>;

interface UseNoteSaversOptions {
  onCreated: (key: string, noteId: Id<"notes">) => void;
  onProblem: (key: string, saver: Saver) => void;
}

/**
 * Keeps one saver for each note that is open or still has text to save, so that
 * nothing is lost when switching notes. A new note keeps its key after it is
 * created, which lets the editor stay as it is while someone types.
 */
export function useNoteSavers(options: UseNoteSaversOptions) {
  const create = useMutation(api.notes.createNote);
  const update = useMutation(api.notes.updateNote);
  const [savers] = useState(() => new Map<string, Saver>());
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  });

  function open(key: string, note: Note | null, draft?: NoteText): Saver {
    const existing = savers.get(key);
    if (existing) return existing;

    const saver: Saver = new NoteSaver<Id<"notes">>(
      note,
      {
        create,
        update,
        onCreated: (noteId) => optionsRef.current.onCreated(key, noteId),
        onProblem: () => optionsRef.current.onProblem(key, saver),
      },
      draft
    );
    savers.set(key, saver);
    return saver;
  }

  /** Saves everything that is left. Resolves to false if some text remains. */
  async function saveAll() {
    const all = [...savers.values()];
    const timeout = new Promise((resolve) => setTimeout(resolve, 4_000));
    await Promise.race([Promise.all(all.map((s) => s.flush())), timeout]);
    return all.every((saver) => !saver.hasUnsavedText);
  }

  useEffect(() => {
    const saveNow = () => savers.forEach((saver) => void saver.flush());
    const handleHidden = () => {
      if (document.visibilityState === "hidden") saveNow();
    };
    const handleLeave = (event: BeforeUnloadEvent) => {
      if (![...savers.values()].some((saver) => saver.hasUnsavedText)) return;
      saveNow();
      event.preventDefault();
    };

    document.addEventListener("visibilitychange", handleHidden);
    window.addEventListener("beforeunload", handleLeave);
    return () => {
      document.removeEventListener("visibilitychange", handleHidden);
      window.removeEventListener("beforeunload", handleLeave);
      saveNow();
    };
  }, [savers]);

  return { savers, open, saveAll };
}
