import { expect, test } from "vitest";
import { generateChunks } from "../src/lib/embeddings";

test("splits on blank lines and drops empty chunks", () => {
  expect(generateChunks("Title\n\n\n\n first \n\nsecond")).toEqual([
    "Title",
    "first",
    "second",
  ]);
  expect(generateChunks(" \n\n ")).toEqual([]);
});

test("splits a paragraph that is too long for the model", () => {
  const chunks = generateChunks("a".repeat(9000));
  expect(chunks.map((chunk) => chunk.length)).toEqual([4000, 4000, 1000]);
});

test("joins short paragraphs when a note has very many", () => {
  const lines = Array.from({ length: 5000 }, (_, i) => `line ${i}`);
  const chunks = generateChunks(lines.join("\n\n"));
  expect(chunks.length).toBeLessThan(50);
  expect(chunks.join("\n\n")).toBe(lines.join("\n\n"));
});
