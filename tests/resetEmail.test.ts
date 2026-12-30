import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { resetEmail } from "../convex/resetEmail";

const { html, subject } = resetEmail("01234567", 15);

test("shows the code and how long it works", () => {
  // No space between the halves, or a double-click selects only one of them.
  expect(html).toMatch(/>0123<span[^>]*>4567<\/span>/);
  expect(html).toContain("for 15 minutes");
});

test("keeps the code out of the subject, which send-jer logs", () => {
  expect(subject).not.toMatch(/\d/);
});

test("has no links, and loads only the logo", () => {
  expect(html).not.toMatch(/<a |url\(/);
  const [address, ...others] = html.match(/https?:[^"]+/g)!;
  expect(others).toEqual([]);
  expect(existsSync(`public${new URL(address).pathname}`)).toBe(true);
});
