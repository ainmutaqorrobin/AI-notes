import { cn } from "@/lib/utils";
import { Bot, User2 } from "lucide-react";
import { isTextUIPart, isToolUIPart, UIMessage } from "ai";
import Markdown from "./markdown";

interface ChatMessageProps {
  message: UIMessage;
  /** True while more of this message may still arrive. */
  isPending: boolean;
}

function ChatMessage({ message, isPending }: ChatMessageProps) {
  // Text written before a search is only a lead-in, so show what follows it.
  const lastToolIndex = message.parts.findLastIndex(isToolUIPart);
  const text = message.parts
    .slice(lastToolIndex + 1)
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("\n\n");

  // The reply failed before any text arrived. The chat shows the error.
  if (!text && !isPending) return null;

  return (
    <div
      className={cn(
        "flex w-full flex-col gap-2",
        message.role === "user" ? "items-end" : "items-start"
      )}
    >
      <div className="flex items-center gap-2 px-1 text-sm font-semibold text-muted-foreground">
        {message.role === "assistant" ? (
          <>
            <Bot className="size-3.5 text-muted-foreground" />
            Assistant
          </>
        ) : (
          <>
            <User2 className="size-3.5" />
            You
          </>
        )}
      </div>

      <div
        className={cn(
          "prose prose-neutral dark:prose-invert max-w-full break-words rounded-md border px-4 py-3 text-sm leading-relaxed [&_*]:break-words",
          message.role === "user"
            ? "max-w-[88%] bg-secondary text-secondary-foreground"
            : "bg-muted max-w-[94%] border-border"
        )}
      >
        {text ? (
          <Markdown>{text}</Markdown>
        ) : (
          <div className="italic">Searching notes...</div>
        )}
      </div>
    </div>
  );
}

export default ChatMessage;
