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

test("loads nothing and links nowhere", () => {
  expect(html).not.toMatch(/https?:|<img|<a |url\(/);
});
