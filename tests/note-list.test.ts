import { expect, test } from "vitest";
import {
  formatNoteTime,
  getSnippet,
  searchNotes,
  sortNotes,
} from "../src/lib/note-list";

const note = (_id: string, title: string, body: string, updatedAt?: number) => ({
  _id,
  _creationTime: 5,
  title,
  body,
  updatedAt,
});
const ids = (notes: { _id: string }[]) => notes.map((n) => n._id).join("");

test("search needs every word, in the title or text, ignoring accents", () => {
  const notes = [note("a", "Résumé", "send Friday"), note("b", "Trip", "Friday")];
  expect(ids(searchNotes(notes, " RESUME friday "))).toBe("a");
  expect(ids(searchNotes(notes, "friday"))).toBe("ab");
  expect(ids(searchNotes(notes, "  "))).toBe("ab");
  expect(ids(searchNotes(notes, "monday"))).toBe("");
});

test("newest change first, except that the open note stays put", () => {
  const notes = [note("a", "", "", 9), note("b", "", ""), note("c", "", "", 7)];
  expect(ids(sortNotes(notes, null))).toBe("acb");
  expect(ids(sortNotes(notes, { noteId: "a", updatedAt: 6 }))).toBe("cab");
});

test("the snippet is one line and moves to the match", () => {
  expect(getSnippet("one\n\ntwo", "")).toBe("one two");
  const long = `${"filler ".repeat(40)}needle here`;
  expect(getSnippet(long, "needle")).toMatch(/^….*needle here$/);
  expect(getSnippet(long, "absent").startsWith("filler")).toBe(true);
});

test("times are short", () => {
  const now = new Date(2026, 11, 30, 15).getTime();
  expect(formatNoteTime(new Date(2026, 11, 30, 9, 5).getTime(), now)).toMatch(/9:05.AM/);
  expect(formatNoteTime(new Date(2026, 11, 29, 23).getTime(), now)).toBe("Yesterday");
  expect(formatNoteTime(new Date(2026, 5, 24).getTime(), now)).toBe("Jun 24");
  expect(formatNoteTime(new Date(2025, 5, 24).getTime(), now)).toBe("Jun 24, 2025");
});
