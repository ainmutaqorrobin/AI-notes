import { isTextUIPart, isToolUIPart, UIMessage } from "ai";

interface NoteSummary {
  _id: string;
  title: string;
  body: string;
}

const MAX_FOUND_NOTES = 3;
const MAX_SUGGESTED_TITLE = 60;

/** Matches a link to a note, whatever site address the AI put before it. */
const NOTE_LINK = /\/notes\?noteId=([a-z0-9]+)/;

export function getLinkedNoteId(href: string | undefined) {
  return href?.match(NOTE_LINK)?.[1];
}

/** Text written before a search is only a lead-in, so take what follows it. */
export function getMessageText(message: UIMessage) {
  const lastSearch = message.parts.findLastIndex(isToolUIPart);
  return message.parts
    .slice(lastSearch + 1)
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("\n\n")
    .trim();
}

/** What to show while there is no answer text yet. */
export function getProgressText(message: UIMessage | undefined) {
  const lastSearch =
    message?.role === "assistant"
      ? message.parts.findLast(isToolUIPart)
      : undefined;
  return lastSearch?.state === "output-available"
    ? "Writing the answer…"
    : "Searching your notes…";
}

function getFoundNoteIds(message: UIMessage): string[] {
  return message.parts.filter(isToolUIPart).flatMap((part) => {
    if (part.state !== "output-available" || !Array.isArray(part.output))
      return [];
    return part.output.flatMap((note) =>
      typeof note?.id === "string" ? [note.id] : []
    );
  });
}

/**
 * The notes behind an answer: those it links to, or else the closest ones the
 * search found. Only notes that still exist are included, because the AI can
 * invent a link and a note can be deleted later.
 */
export function getSources<T extends NoteSummary>(
  message: UIMessage,
  notes: T[]
): { isLinked: boolean; notes: T[] } {
  const byId = new Map(notes.map((note) => [note._id, note]));
  const pick = (ids: string[]) =>
    [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);

  const linked = pick(
    [...getMessageText(message).matchAll(new RegExp(NOTE_LINK, "g"))].map(
      (match) => match[1]
    )
  );
  if (linked.length > 0) return { isLinked: true, notes: linked };
  return {
    isLinked: false,
    notes: pick(getFoundNoteIds(message)).slice(0, MAX_FOUND_NOTES),
  };
}

/** Example questions, using the person's own notes. Expects newest first. */
export function getSuggestions(notes: NoteSummary[]) {
  if (notes.length === 0) return [];
  const titles = notes
    .filter((note) => note.body.trim())
    .map((note) => note.title.trim())
    .filter((title) => title && title.length <= MAX_SUGGESTED_TITLE);
  const [first, second] = new Set(titles);
  return [
    first && `Summarize “${first}”`,
    second && `What is still open in “${second}”?`,
    "Which tasks have I written down?",
  ].filter((question): question is string => Boolean(question));
}

/** Says why there is no answer. The server's refusals are in convex/http.ts. */
export function getProblemText(error: Error | undefined) {
  if (error?.message.includes("TOO_MANY_QUESTIONS"))
    return "That is a lot of questions for now. Wait a few minutes, then try again.";
  return "The answer did not come through. Check your connection and try again.";
}
