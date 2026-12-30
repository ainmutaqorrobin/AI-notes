"use client";

import { Button } from "@/components/ui/button";
import { getUpdatedAt, sortNotes } from "@/lib/note-list";
import { NoteText } from "@/lib/note-saver";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { Sparkles } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import { AIChat } from "./ai-chat";
import { NoteEditor } from "./note-editor";
import { NoteList } from "./note-list";
import { Note, Saver, useNoteSavers } from "./use-note-savers";

const NEW_NOTE = "new";

let draftCount = 0;
const nextDraftKey = () => `draft-${++draftCount}`;

function showInUrl(noteId: string | null, mode: "push" | "replace" = "push") {
  const url = noteId ? `/notes?noteId=${noteId}` : "/notes";
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

/** Matches the `md` classes below. Under it, the chat covers the whole screen. */
const isPhone = () => !window.matchMedia("(min-width: 48rem)").matches;

export function NotesWorkspace() {
  const notes = useQuery(api.notes.getUserNotes);
  const deleteNote = useMutation(api.notes.deleteNote);
  const restoreNote = useMutation(api.notes.restoreNote);
  const [chatOpen, setChatOpen] = useState(false);
  /** True if opening the chat added a history entry, so that Back closes it. */
  const chatInHistory = useRef(false);

  const openId = useSearchParams().get("noteId");
  const [draftKey, setDraftKey] = useState(nextDraftKey);
  /** Notes that were created here, with the draft key they still use. */
  const [draftKeys, setDraftKeys] = useState<Record<string, string>>({});

  const openKey =
    openId === null
      ? null
      : openId === NEW_NOTE
        ? draftKey
        : (draftKeys[openId] ?? openId);
  const openKeyRef = useRef<string | null>(null);

  const { savers, open, saveAll } = useNoteSavers({
    onCreated(key, noteId) {
      setDraftKeys((keys) => ({ ...keys, [noteId]: key }));
      // draftKey stays the same here. Changing it before the URL has changed
      // would rebuild the editor while someone is typing in it.
      if (openKeyRef.current === key) showInUrl(noteId, "replace");
    },
    onProblem(key, saver) {
      // The open note shows its own message.
      if (openKeyRef.current === key) return;
      const { noteId, text } = saver.getState();
      toast.error(`“${text.title.trim() || "Untitled"}” is not saved yet`, {
        id: key,
        duration: Infinity,
        action: {
          label: "Open note",
          onClick: () => {
            if (noteId === null) setDraftKey(key);
            showInUrl(noteId ?? NEW_NOTE);
          },
        },
      });
    },
  });

  const openNote = notes?.find((note) => note._id === openId);
  const saver = getOpenSaver();

  function getOpenSaver(): Saver | null {
    if (openKey === null) return null;
    if (openId === NEW_NOTE) return open(openKey, null);
    const existing = savers.get(openKey);
    // Deleted somewhere else. Only keep showing it if there is text to rescue.
    if (existing && notes && !openNote && existing.isKnownToServer)
      return existing.hasUnsavedText ? existing : null;
    return existing ?? (openNote ? open(openKey, openNote) : null);
  }

  useEffect(() => {
    if (saver && openNote) saver.receive(openNote);
  }, [saver, openNote]);

  // Save a note when leaving it, and forget it once there is nothing to save.
  useEffect(() => {
    openKeyRef.current = openKey;
    if (openKey === null) return;
    toast.dismiss(openKey);
    return () => {
      openKeyRef.current = null;
      const left = savers.get(openKey);
      void left?.flush().then(() => {
        if (openKeyRef.current !== openKey && !left.hasUnsavedText)
          savers.delete(openKey);
      });
    };
  }, [openKey, savers]);

  // On a phone, the chat would cover the note that was just opened.
  useEffect(() => {
    if (!isPhone()) return;
    chatInHistory.current = false;
    setChatOpen(false);
  }, [openId]);

  useEffect(() => {
    const handleBack = () => {
      if (!chatInHistory.current) return;
      chatInHistory.current = false;
      setChatOpen(false);
    };
    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, []);

  // Closing the chat removes the focused control, so return to its button.
  const wasChatOpen = useRef(false);
  useEffect(() => {
    if (wasChatOpen.current && !chatOpen && document.activeElement === document.body)
      [...document.querySelectorAll<HTMLElement>("[data-ask-ai]")]
        .find((button) => button.offsetParent !== null)
        ?.focus();
    wasChatOpen.current = chatOpen;
  }, [chatOpen]);

  function openChat() {
    setChatOpen(true);
    if (!isPhone()) return;
    window.history.pushState(null, "", window.location.href);
    chatInHistory.current = true;
  }

  function closeChat() {
    setChatOpen(false);
    if (!chatInHistory.current) return;
    chatInHistory.current = false;
    window.history.back();
  }

  const openFromChat = useCallback((noteId: string) => {
    const isOpen = new URLSearchParams(window.location.search).get("noteId") === noteId;
    // Going back from the note should not lead to a chat that has closed.
    if (chatInHistory.current) showInUrl(noteId, "replace");
    else if (!isOpen) showInUrl(noteId);
    chatInHistory.current = false;
    if (isPhone()) setChatOpen(false);
  }, []);

  const [held, setHeld] = useState<{
    noteId: string;
    updatedAt: number;
  } | null>(null);
  if (openNote ? held?.noteId !== openNote._id : held !== null)
    setHeld(
      openNote
        ? { noteId: openNote._id, updatedAt: getUpdatedAt(openNote) }
        : null
    );
  const sortedNotes = useMemo(
    () => (notes ? sortNotes<Note>(notes, held) : undefined),
    [notes, held]
  );

  function startNote(text?: NoteText) {
    const current = savers.get(draftKey);
    const isUsed =
      current && (current.getState().noteId !== null || current.hasUnsavedText);
    if (text || isUsed) {
      const key = nextDraftKey();
      if (text) void open(key, null, text).flush();
      setDraftKey(key);
    }
    showInUrl(NEW_NOTE);
  }

  async function handleDelete(target: Saver) {
    const { noteId, text } = target.getState();
    if (noteId === null) {
      target.discard();
      showInUrl(null);
      return;
    }
    // Sent before the delete, so that Undo brings back the latest text.
    void target.flush();
    const deleted = deleteNote({ noteId });
    showInUrl(null);
    try {
      await deleted;
      toast(`Deleted “${text.title.trim() || "Untitled"}”`, {
        duration: 10_000,
        action: { label: "Undo", onClick: () => void handleUndo(noteId) },
      });
    } catch (error) {
      console.error("Failed to delete note", error);
      toast.error("The note could not be deleted. Try again.");
    }
  }

  async function handleUndo(noteId: Id<"notes">) {
    try {
      await restoreNote({ noteId });
      showInUrl(noteId);
    } catch (error) {
      console.error("Failed to restore note", error);
      toast.error("The note could not be restored.");
    }
  }

  const askButton = (
    <Button
      variant="ghost"
      data-ask-ai
      aria-expanded={chatOpen}
      onClick={() => (chatOpen ? closeChat() : openChat())}
    >
      <Sparkles />
      Ask AI
    </Button>
  );

  return (
    <div className="flex h-dvh">
      <NoteList
        className={cn(
          "w-full md:w-80 lg:w-96",
          openId !== null && "hidden md:flex",
          // Three columns need a wide window. Below that, the chat takes the
          // place of the list, or of the empty space where a note would be.
          chatOpen && "max-md:invisible",
          chatOpen && openId !== null && "md:hidden xl:flex"
        )}
        notes={sortedNotes}
        openId={openId}
        onOpen={(noteId) => showInUrl(noteId)}
        onNew={() => startNote()}
        onAsk={openChat}
        saveAll={saveAll}
      />

      <main
        className={cn(
          "min-w-0 flex-1 bg-card",
          openId === null && "hidden md:block",
          chatOpen && "max-md:invisible",
          chatOpen && openId === null && "md:hidden xl:block"
        )}
      >
        {saver ? (
          <NoteEditor
            key={openKey}
            saver={saver}
            note={openNote}
            actions={askButton}
            isListHidden={chatOpen}
            onClose={() => showInUrl(null)}
            onDelete={() => void handleDelete(saver)}
            onSaveCopy={() => {
              const { text } = saver.getState();
              if (openNote) saver.loadLatest();
              else saver.discard();
              startNote(text);
            }}
          />
        ) : (
          <NoOpenNote
            reason={
              openId === null ? "none" : notes === undefined ? "loading" : "missing"
            }
            hasNotes={notes === undefined || notes.length > 0}
            onNew={() => startNote()}
            onClose={() => showInUrl(null)}
          >
            {askButton}
          </NoOpenNote>
        )}
      </main>

      <AIChat
        className={cn(
          "max-md:fixed max-md:inset-0 max-md:z-40 xl:w-96 xl:flex-none xl:border-l 2xl:w-[28rem]",
          openId === null ? "md:flex-1" : "md:w-96 md:flex-none md:border-l"
        )}
        open={chatOpen}
        notes={sortedNotes}
        onOpenNote={openFromChat}
        onClose={closeChat}
      />
    </div>
  );
}

function NoOpenNote({
  reason,
  hasNotes,
  onNew,
  onClose,
  children,
}: {
  reason: "none" | "loading" | "missing";
  hasNotes: boolean;
  onNew: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (reason === "loading")
    return (
      <p role="status" className="sr-only">
        Loading note
      </p>
    );

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center justify-end px-3">
        {children}
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 pb-24 text-center">
        {reason === "missing" ? (
          <>
            <h2 className="text-xl font-semibold">This note is not available</h2>
            <p className="max-w-sm text-muted-foreground">
              It may have been deleted, or it belongs to another account.
            </p>
            <Button variant="outline" onClick={onClose}>
              Back to notes
            </Button>
          </>
        ) : (
          <>
            <p className="text-muted-foreground">
              {hasNotes ? "Choose a note to read or edit it." : "Your notes open here."}
            </p>
            <Button variant="outline" onClick={onNew}>
              Start a new note
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
