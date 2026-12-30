import logo from "@/assets/logo.png";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatNoteTime,
  getSnippet,
  getUpdatedAt,
  searchNotes,
} from "@/lib/note-list";
import { cn } from "@/lib/utils";
import { Plus, Search, Sparkles, X } from "lucide-react";
import Image from "next/image";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { SettingsMenu } from "./settings-menu";
import { Note } from "./use-note-savers";

interface NoteListProps {
  className?: string;
  notes: Note[] | undefined;
  openId: string | null;
  onOpen: (noteId: string) => void;
  onNew: () => void;
  onAsk: () => void;
  saveAll: () => Promise<boolean>;
}

export function NoteList({
  className,
  notes,
  openId,
  onOpen,
  onNew,
  onAsk,
  saveAll,
}: NoteListProps) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const found = notes && searchNotes(notes, deferredQuery);

  // On a phone, closing a note returns here. Go back to where the person was.
  const lastOpenId = useRef(openId);
  useEffect(() => {
    const closedId = lastOpenId.current;
    lastOpenId.current = openId;
    if (openId !== null || closedId === null) return;
    if (document.activeElement !== document.body) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-note-id="${CSS.escape(closedId)}"]`)
      ?.focus();
  }, [openId]);

  function clearSearch() {
    setQuery("");
    searchRef.current?.focus();
  }

  return (
    <div
      className={cn(
        "flex shrink-0 flex-col border-border bg-background md:border-r",
        className
      )}
    >
      <header className="flex h-14 shrink-0 items-center gap-2 px-4">
        <Image src={logo} alt="" width={24} height={24} />
        <h1 className="flex-1 text-lg font-semibold">AI Notes</h1>
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Ask AI"
          data-ask-ai
          onClick={onAsk}
        >
          <Sparkles />
        </Button>
        <Button onClick={onNew}>
          <Plus />
          New note
        </Button>
      </header>

      <div role="search" className="relative px-4 pb-3">
        <Search className="pointer-events-none absolute top-2.5 left-7 touch:top-3 size-4 text-muted-foreground" />
        <Input
          ref={searchRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setQuery("");
          }}
          aria-label="Search notes"
          placeholder="Search notes"
          autoComplete="off"
          className="px-10"
        />
        {query && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-0 right-4"
            aria-label="Clear search"
            onClick={clearSearch}
          >
            <X />
          </Button>
        )}
      </div>
      <p role="status" className="sr-only">
        {deferredQuery.trim() && found
          ? `${found.length} ${found.length === 1 ? "note" : "notes"} found`
          : ""}
      </p>

      <nav aria-label="Notes" className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {found === undefined ? (
          <ListSkeleton />
        ) : notes?.length === 0 ? (
          <p className="px-4 py-8 text-muted-foreground">
            No notes yet. Your first one will show up here.
          </p>
        ) : found.length === 0 ? (
          <div className="flex flex-col items-start gap-3 px-2 py-6">
            <p className="max-w-full px-2 break-words text-muted-foreground">
              No notes contain “{deferredQuery.trim()}”.
            </p>
            <Button variant="outline" onClick={clearSearch}>
              Clear search
            </Button>
          </div>
        ) : (
          <ul ref={listRef} className="space-y-0.5">
            {found.map((note) => (
              <NoteRow
                key={note._id}
                note={note}
                query={deferredQuery}
                isOpen={note._id === openId}
                onOpen={onOpen}
              />
            ))}
          </ul>
        )}
      </nav>

      <footer className="shrink-0 border-t border-border p-2">
        <SettingsMenu saveAll={saveAll} />
      </footer>
    </div>
  );
}

function NoteRow({
  note,
  query,
  isOpen,
  onOpen,
}: {
  note: Note;
  query: string;
  isOpen: boolean;
  onOpen: (noteId: string) => void;
}) {
  return (
    <li className="[contain-intrinsic-size:auto_5rem] [content-visibility:auto]">
      <a
        href={`/notes?noteId=${note._id}`}
        data-note-id={note._id}
        aria-current={isOpen ? "page" : undefined}
        onClick={(event) => {
          // Leave "open in a new tab" to the browser.
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          if (!isOpen) onOpen(note._id);
        }}
        className={cn(
          "block rounded-md px-3 py-2.5 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2",
          isOpen && "bg-accent"
        )}
      >
        <span className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 truncate font-semibold">
            {note.title.trim() || "Untitled"}
          </span>
          <span className="shrink-0 text-sm text-muted-foreground">
            {formatNoteTime(getUpdatedAt(note))}
          </span>
        </span>
        <span className="mt-0.5 line-clamp-2 text-sm break-words text-muted-foreground">
          {getSnippet(note.body, query) || "No text"}
        </span>
      </a>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-label="Loading notes" className="space-y-5 px-3 py-3">
      {[70, 45, 85, 60, 50].map((width) => (
        <div key={width} className="space-y-2">
          <Skeleton className="h-4 rounded-sm" style={{ width: `${width}%` }} />
          <Skeleton className="h-3.5 w-full rounded-sm" />
        </div>
      ))}
    </div>
  );
}
