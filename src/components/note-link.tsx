import { cn } from "@/lib/utils";
import { ReactNode } from "react";

interface NoteLinkProps {
  noteId: string;
  onOpen: (noteId: string) => void;
  className?: string;
  children: ReactNode;
}

/** A link in the chat that opens a note without reloading the page. */
export function NoteLink({ noteId, onOpen, className, children }: NoteLinkProps) {
  return (
    <a
      href={`/notes?noteId=${noteId}`}
      onClick={(event) => {
        // Leave "open in a new tab" to the browser.
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        onOpen(noteId);
      }}
      className={cn(
        "rounded-sm text-primary underline underline-offset-4 hover:text-primary-hover focus-visible:outline-2",
        className
      )}
    >
      {children}
    </a>
  );
}
