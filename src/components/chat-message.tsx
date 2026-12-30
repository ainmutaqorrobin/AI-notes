import { getMessageText, getSources } from "@/lib/chat";
import { UIMessage } from "ai";
import { Doc } from "../../convex/_generated/dataModel";
import Markdown from "./markdown";
import { NoteLink } from "./note-link";

interface ChatMessageProps {
  message: UIMessage;
  notes: Doc<"notes">[];
  /** True while more of this message may still arrive. */
  isPending: boolean;
  onOpenNote: (noteId: string) => void;
}

function ChatMessage({ message, notes, isPending, onOpenNote }: ChatMessageProps) {
  const text = getMessageText(message);
  // Until there is text, the chat shows its progress or what went wrong.
  if (!text) return null;

  if (message.role === "user")
    return (
      <li className="ml-auto w-fit max-w-[85%] rounded-lg bg-secondary px-4 py-2.5 break-words whitespace-pre-wrap text-secondary-foreground">
        <span className="sr-only">You asked: </span>
        {text}
      </li>
    );

  return (
    <li>
      <span className="sr-only">Answer: </span>
      <div
        data-answer
        className="prose prose-neutral dark:prose-invert max-w-none leading-relaxed break-words prose-headings:text-lg"
      >
        <Markdown onOpenNote={onOpenNote}>{text}</Markdown>
      </div>
      {!isPending && (
        <Sources message={message} notes={notes} onOpenNote={onOpenNote} />
      )}
    </li>
  );
}

function Sources({
  message,
  notes,
  onOpenNote,
}: Omit<ChatMessageProps, "isPending">) {
  const sources = getSources(message, notes);
  if (sources.notes.length === 0) return null;

  return (
    <div className="mt-3 border-t border-border pt-2 text-sm">
      <p className="text-muted-foreground">
        {sources.isLinked ? "From your notes" : "Closest notes found"}
      </p>
      <ul>
        {sources.notes.map((note) => (
          <li key={note._id}>
            <NoteLink
              noteId={note._id}
              onOpen={onOpenNote}
              className="block truncate py-1.5 max-md:py-3"
            >
              {note.title.trim() || "Untitled"}
            </NoteLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default ChatMessage;
