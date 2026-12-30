import { UIMessage } from "ai";
import { expect, test } from "vitest";
import {
  getLinkedNoteId,
  getMessageText,
  getProgressText,
  getSources,
  getSuggestions,
} from "../src/lib/chat";

const notes = ["a", "b", "c", "d"].map((id) => ({
  _id: id,
  title: `Note ${id}`,
  body: "Text",
}));

const search = (ids: string[]) => ({
  type: "tool-findRelatedNotes" as const,
  toolCallId: "1",
  state: "output-available" as const,
  input: {},
  output: ids.map((id) => ({ id, title: "Old title", body: "" })),
});
const answer = (...parts: UIMessage["parts"]): UIMessage => ({
  id: "1",
  role: "assistant",
  parts,
});
const text = (text: string) => ({ type: "text" as const, text });
const sourceIds = (message: UIMessage) => {
  const { isLinked, notes: found } = getSources(message, notes);
  return { isLinked, ids: found.map((note) => note._id) };
};

test("sources are the notes that the answer links to, once each", () => {
  const message = answer(
    search(["a", "b", "c"]),
    text("[C](/notes?noteId=c), [again](/notes?noteId=c), [B](https://x.y/notes?noteId=b)")
  );
  expect(sourceIds(message)).toEqual({ isLinked: true, ids: ["c", "b"] });
});

test("without links, the closest notes found are shown", () => {
  const message = answer(search(["d", "a"]), search(["a", "b", "c"]), text("Sorry"));
  expect(sourceIds(message)).toEqual({ isLinked: false, ids: ["d", "a", "b"] });
});

test("invented links and deleted notes are left out", () => {
  const message = answer(search(["gone", "b"]), text("[X](/notes?noteId=invented)"));
  expect(sourceIds(message)).toEqual({ isLinked: false, ids: ["b"] });
  expect(sourceIds(answer(text("Hi")))).toEqual({ isLinked: false, ids: [] });
});

test("the text before a search is not part of the answer", () => {
  const message = answer(text("Let me look."), search(["a"]), text("It is pink."));
  expect(getMessageText(message)).toBe("It is pink.");
  expect(getMessageText(answer(text("Let me look."), search(["a"])))).toBe("");
});

test("progress follows the search", () => {
  const question: UIMessage = { id: "0", role: "user", parts: [text("Why?")] };
  expect(getProgressText(question)).toBe("Searching your notes…");
  expect(getProgressText(answer())).toBe("Searching your notes…");
  expect(getProgressText(answer(search(["a"])))).toBe("Writing the answer…");
});

test("only note links are opened in the app", () => {
  expect(getLinkedNoteId("/notes?noteId=k17a")).toBe("k17a");
  expect(getLinkedNoteId("https://example.com/")).toBeUndefined();
  expect(getLinkedNoteId(undefined)).toBeUndefined();
});

test("example questions use recent notes with a short title and text", () => {
  const recent = [
    { _id: "1", title: "", body: "Text" },
    { _id: "2", title: "No text", body: " " },
    { _id: "3", title: "Long ".repeat(30), body: "Text" },
    { _id: "4", title: "Pricing", body: "Text" },
    { _id: "5", title: "Pricing", body: "Text" },
    { _id: "6", title: "Trip", body: "Text" },
  ];
  expect(getSuggestions(recent)).toEqual([
    "Summarize “Pricing”",
    "What is still open in “Trip”?",
    "Which tasks have I written down?",
  ]);
  expect(getSuggestions([])).toEqual([]);
});
