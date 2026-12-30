interface ListedNote {
  _id: string;
  _creationTime: number;
  title: string;
  body: string;
  updatedAt?: number;
}

const SNIPPET_LENGTH = 140;

/** Ignores case and accents, so "resume" finds "Résumé". */
function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function getWords(query: string) {
  return normalize(query).split(/\s+/).filter(Boolean);
}

export function getUpdatedAt(note: ListedNote) {
  return note.updatedAt ?? note._creationTime;
}

/** Keeps the notes that contain every word of the query. */
export function searchNotes<T extends ListedNote>(notes: T[], query: string) {
  const words = getWords(query);
  if (words.length === 0) return notes;
  return notes.filter((note) => {
    const text = normalize(`${note.title}\n${note.body}`);
    return words.every((word) => text.includes(word));
  });
}

/**
 * Newest change first. `held` keeps the open note where it was when it was
 * opened, so that it does not jump to the top while someone types in it.
 */
export function sortNotes<T extends ListedNote>(
  notes: T[],
  held: { noteId: string; updatedAt: number } | null
) {
  const sortTime = (note: T) =>
    held?.noteId === note._id ? held.updatedAt : getUpdatedAt(note);
  return [...notes].sort((a, b) => sortTime(b) - sortTime(a));
}

/** One line of the note, starting near the first match when searching. */
export function getSnippet(body: string, query: string) {
  const text = body.replace(/\s+/g, " ").trim();
  const normalized = normalize(text);
  const positions = getWords(query)
    .map((word) => normalized.indexOf(word))
    .filter((position) => position >= 0);
  const match = positions.length > 0 ? Math.min(...positions) : 0;
  if (match < 40) return text.slice(0, SNIPPET_LENGTH);

  const start = text.lastIndexOf(" ", match - 20) + 1;
  return `…${text.slice(start, start + SNIPPET_LENGTH)}`;
}

/** The time for today, otherwise the date. */
export function formatNoteTime(time: number, now = Date.now()) {
  const date = new Date(time);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString())
    return date.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year:
      date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}
