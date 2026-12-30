"use client";

import ChatMessage from "@/components/chat-message";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getMessageText, getProgressText, getSuggestions } from "@/lib/chat";
import { cn } from "@/lib/utils";
import { useChat } from "@ai-sdk/react";
import { useAuthToken } from "@convex-dev/auth/react";
import { DefaultChatTransport } from "ai";
import { ArrowDown, ArrowUp, Square, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Note } from "./use-note-savers";

const convexSiteUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.replace(
  /\.cloud$/,
  ".site"
);

interface AIChatProps {
  className?: string;
  open: boolean;
  /** Newest first, or undefined while they load. */
  notes: Note[] | undefined;
  onOpenNote: (noteId: string) => void;
  onClose: () => void;
}

/** Stays mounted while closed, so the conversation is still there later. */
export function AIChat({
  className,
  open,
  notes = [],
  onOpenNote,
  onClose,
}: AIChatProps) {
  const [input, setInput] = useState("");
  const [isStopped, setIsStopped] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [isAtEnd, setIsAtEnd] = useState(true);
  const token = useAuthToken();
  const panelRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);

  const {
    messages,
    sendMessage,
    setMessages,
    regenerate,
    stop,
    clearError,
    status,
  } = useChat({
    transport: new DefaultChatTransport({
      api: `${convexSiteUrl}/api/chat`,
      headers: { Authorization: `Bearer ${token}` },
    }),
  });

  const isBusy = status === "submitted" || status === "streaming";
  const lastMessage = messages.at(-1);
  const hasAnswerText =
    lastMessage?.role === "assistant" && getMessageText(lastMessage) !== "";
  const progress = isBusy && !hasAnswerText ? getProgressText(lastMessage) : "";

  useEffect(() => {
    if (!open) return;
    // On a touch screen, typing would cover the examples with the keyboard.
    if (window.matchMedia("(pointer: coarse)").matches) panelRef.current?.focus();
    else composerRef.current?.focus();
    followRef.current = true;
  }, [open]);

  // Follow new text, unless the person has scrolled up to read.
  useLayoutEffect(() => {
    const area = scrollRef.current;
    if (area && followRef.current) area.scrollTop = area.scrollHeight;
  }, [open, messages, status]);

  // Read out the whole answer once, instead of every piece as it arrives.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (progress) setAnnouncement(progress);
    else if (wasBusy.current && !isBusy) {
      const answers = scrollRef.current?.querySelectorAll("[data-answer]");
      setAnnouncement(
        status === "ready" && !isStopped
          ? (answers?.[answers.length - 1]?.textContent ?? "")
          : ""
      );
    }
    wasBusy.current = isBusy;
  }, [progress, isBusy, status, isStopped]);

  function ask(text: string) {
    if (!text.trim() || isBusy) return;
    followRef.current = true;
    setIsStopped(false);
    void sendMessage({ text: text.trim() });
    composerRef.current?.focus();
  }

  function submit() {
    if (!input.trim() || isBusy) return;
    ask(input);
    setInput("");
  }

  function askAgain() {
    followRef.current = true;
    setIsStopped(false);
    void regenerate();
    composerRef.current?.focus();
  }

  function startOver() {
    setIsStopped(false);
    setAnnouncement("");
    clearError();
    setMessages([]);
    composerRef.current?.focus();
  }

  if (!open) return null;

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label="Ask your notes"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) onClose();
      }}
      className={cn("flex flex-col bg-background outline-none", className)}
    >
      <header className="flex h-14 shrink-0 items-center gap-1 pr-3 pl-4">
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">
          Ask your notes
        </h2>
        {messages.length > 0 && (
          <Button variant="ghost" disabled={isBusy} onClick={startOver}>
            New chat
          </Button>
        )}
        <Button variant="ghost" size="icon" aria-label="Close chat" onClick={onClose}>
          <X />
        </Button>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={({ currentTarget: area }) => {
            const left = area.scrollHeight - area.scrollTop - area.clientHeight;
            followRef.current = left < 24;
            setIsAtEnd(followRef.current);
          }}
          // "relative" keeps the hidden text for screen readers in this box.
          // Without it, a long chat makes the whole page scroll.
          className="relative h-full overflow-y-auto"
        >
          <div className="mx-auto max-w-2xl px-4 pt-2 pb-6">
            {messages.length === 0 ? (
              <EmptyChat notes={notes} onAsk={ask} />
            ) : (
              <ol className="space-y-6">
                {messages.map((message) => (
                  <ChatMessage
                    key={message.id}
                    message={message}
                    notes={notes}
                    isPending={isBusy && message === lastMessage}
                    onOpenNote={onOpenNote}
                  />
                ))}
              </ol>
            )}
            {progress && (
              <p className="mt-6 animate-pulse text-muted-foreground">{progress}</p>
            )}
            <div role="alert">
              {status === "error" && (
                <Problem
                  message="The answer did not come through. Check your connection and try again."
                  onRetry={askAgain}
                />
              )}
            </div>
            <div role="status">
              {isStopped && !isBusy && status !== "error" && (
                <Problem message="You stopped this answer." onRetry={askAgain} />
              )}
            </div>
          </div>
        </div>
        {!isAtEnd && (
          <Button
            variant="outline"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-float"
            onClick={() => {
              const area = scrollRef.current;
              area?.scrollTo({ top: area.scrollHeight });
              composerRef.current?.focus({ preventScroll: true });
            }}
          >
            <ArrowDown />
            Latest
          </Button>
        )}
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>

      <form
        className="mx-auto flex w-full max-w-2xl shrink-0 items-end gap-2 p-4 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Textarea
          ref={composerRef}
          rows={1}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key !== "Enter" ||
              event.shiftKey ||
              event.nativeEvent.isComposing
            )
              return;
            event.preventDefault();
            submit();
          }}
          aria-label="Your question"
          placeholder="Ask a question"
          maxLength={1000}
          className="max-h-40 min-h-9 flex-1 resize-none py-1.5 text-sm leading-normal touch:min-h-10 touch:text-base"
        />
        {isBusy ? (
          <Button
            key="stop"
            variant="outline"
            onClick={() => {
              setIsStopped(true);
              void stop();
              composerRef.current?.focus();
            }}
            type="button"
          >
            <Square />
            Stop
          </Button>
        ) : (
          <Button
            key="send"
            type="submit"
            variant="outline"
            size="icon"
            aria-label="Send question"
            disabled={!input.trim()}
          >
            <ArrowUp />
          </Button>
        )}
      </form>
    </aside>
  );
}

function EmptyChat({
  notes,
  onAsk,
}: {
  notes: Note[];
  onAsk: (question: string) => void;
}) {
  const suggestions = getSuggestions(notes);
  if (suggestions.length === 0)
    return (
      <p className="text-muted-foreground">
        Answers come from your notes. Write one first, then ask about it here.
      </p>
    );

  return (
    <>
      <p className="text-muted-foreground">
        Answers come from your notes, with links to the ones used. For example:
      </p>
      <ul className="mt-4 space-y-2">
        {suggestions.map((question) => (
          <li key={question}>
            <Button
              variant="outline"
              className="h-auto min-h-9 max-w-full justify-start py-1.5 text-left font-normal whitespace-normal touch:h-auto touch:min-h-10"
              onClick={() => onAsk(question)}
            >
              <span className="min-w-0 break-words">{question}</span>
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Problem({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 rounded-md border border-input bg-muted px-4 py-3">
      <p className="min-w-48 flex-1">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
