import { getLinkedNoteId } from "@/lib/chat";
import { memo } from "react";
import ReactMarkdown from "react-markdown";
import { NoteLink } from "./note-link";

interface MarkdownProps {
  children: string;
  onOpenNote: (noteId: string) => void;
}

// Images are left out. Text copied into a note could otherwise make an answer
// load one from another site, with parts of the notes in its address.
const DISALLOWED = ["img"];

function Markdown({ children, onOpenNote }: MarkdownProps) {
  return (
    <ReactMarkdown
      disallowedElements={DISALLOWED}
      components={{
        a: ({ href, children }) => {
          const noteId = getLinkedNoteId(href);
          return noteId ? (
            <NoteLink noteId={noteId} onOpen={onOpenNote}>
              {children}
            </NoteLink>
          ) : (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline underline-offset-4"
            >
              {children}
            </a>
          );
        },
      }}
    >
      {children}
    </ReactMarkdown>
  );
}

export default memo(Markdown);
