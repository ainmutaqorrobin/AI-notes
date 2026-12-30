import { ConvexError } from "convex/values";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NoteSaver, ServerNote } from "../src/lib/note-saver";

const note = (revision: number, body: string): ServerNote<string> => ({
  _id: "n",
  title: "T",
  body,
  revision,
});

function setup(start: ServerNote<string> | null = note(1, "a")) {
  let revision = start?.revision ?? 0;
  const create = vi.fn(async () => {
    revision = 1;
    return "n";
  });
  const update = vi.fn<
    (edit: { body: string; baseRevision: number }) => Promise<{
      revision: number;
    }>
  >(async () => ({ revision: ++revision }));
  const onCreated = vi.fn();
  const onProblem = vi.fn();
  const saver = new NoteSaver<string>(start, {
    create,
    update,
    onCreated,
    onProblem,
  });
  const type = (body: string) => saver.change({ title: "T", body });
  const status = () => saver.getState().status;
  const body = () => saver.getState().text.body;
  return { saver, create, update, onCreated, onProblem, type, status, body };
}

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const reject = (code: string) => new ConvexError({ code });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

test("saves once, after a pause", async () => {
  const { type, update, status } = setup();
  type("ab");
  await tick(500);
  type("abc");
  await tick(900);
  expect(update).not.toHaveBeenCalled();
  expect(status()).toBe("unsaved");
  await tick(200);
  expect(update).toHaveBeenCalledTimes(1);
  expect(update.mock.calls[0][0]).toMatchObject({ body: "abc", baseRevision: 1 });
  expect(status()).toBe("saved");
});

test("saves during long typing without a pause", async () => {
  const { type, update } = setup();
  for (let i = 0; i < 25; i++) {
    type(`text ${i}`);
    await tick(500);
  }
  expect(update).toHaveBeenCalledTimes(1);
});

test("a new note is created once, and not while it is blank", async () => {
  const { saver, type, create, update, onCreated } = setup(null);
  saver.change({ title: " ", body: "\n" });
  await tick(5_000);
  await saver.flush();
  expect(create).not.toHaveBeenCalled();
  expect(saver.hasUnsavedText).toBe(false);

  type("a");
  await tick(1_100);
  type("ab");
  await tick(1_100);
  expect(create).toHaveBeenCalledTimes(1);
  expect(onCreated).toHaveBeenCalledWith("n");
  expect(update.mock.calls[0][0]).toMatchObject({ body: "ab", baseRevision: 1 });
});

test("text typed during a save is saved next", async () => {
  const { saver, type, update, body } = setup();
  let finish: (result: { revision: number }) => void = () => {};
  update.mockImplementationOnce(() => new Promise((r) => (finish = r)));
  type("first");
  await tick(1_100);
  type("second");
  const flushed = saver.flush();
  finish({ revision: 2 });
  await flushed;
  expect(body()).toBe("second");
  expect(update).toHaveBeenLastCalledWith(
    expect.objectContaining({ body: "second", baseRevision: 2 })
  );
  expect(saver.hasUnsavedText).toBe(false);
});

test("a failed save keeps the text and tries again", async () => {
  const { saver, type, update, status, body, onProblem } = setup();
  update.mockRejectedValueOnce(new Error("server"));
  type("keep me");
  await tick(1_100);
  expect(status()).toBe("failed");
  expect(saver.hasUnsavedText).toBe(true);
  expect(onProblem).toHaveBeenCalledTimes(1);
  await tick(5_100);
  expect(status()).toBe("saved");
  expect(body()).toBe("keep me");
});

test("says so when a save takes long, as when offline", async () => {
  const { type, update, status } = setup();
  update.mockImplementationOnce(() => new Promise(() => {}));
  type("x");
  await tick(1_100);
  expect(status()).toBe("saving");
  await tick(8_000);
  expect(status()).toBe("slow");
});

test("a conflict stops saving until the person chooses", async () => {
  const { saver, type, update, status, body } = setup();
  update.mockRejectedValueOnce(reject("CONFLICT"));
  type("mine");
  await tick(1_100);
  saver.receive(note(2, "theirs"));
  type("mine, longer");
  await tick(60_000);
  expect(update).toHaveBeenCalledTimes(1);
  expect(status()).toBe("conflict");
  expect(body()).toBe("mine, longer");

  saver.loadLatest();
  expect(body()).toBe("theirs");
  type("theirs, edited");
  await tick(1_100);
  expect(update.mock.calls[1][0]).toMatchObject({ baseRevision: 2 });
});

test("shows a change from elsewhere, but never over unsaved text", async () => {
  const { saver, type, body } = setup();
  saver.receive(note(2, "from phone"));
  expect(body()).toBe("from phone");
  type("typing");
  saver.receive(note(3, "from phone again"));
  expect(body()).toBe("typing");
});

test("an older copy from the server does not undo a save", async () => {
  const { saver, type, body } = setup();
  type("new");
  await tick(1_100);
  saver.receive(note(1, "a"));
  expect(body()).toBe("new");
});

test("a note deleted elsewhere keeps the text, and saves if restored", async () => {
  const { saver, type, update, status, body } = setup();
  update.mockRejectedValueOnce(reject("NOT_FOUND"));
  type("still here");
  await tick(1_100);
  expect(status()).toBe("missing");
  expect(body()).toBe("still here");
  saver.receive(note(1, "a"));
  await tick(0);
  expect(status()).toBe("saved");
});

test("text that is too long is kept and not sent", async () => {
  const { saver, type, update, status } = setup();
  type("a".repeat(100_001));
  await tick(1_100);
  expect(status()).toBe("tooLong");
  expect(saver.hasUnsavedText).toBe(true);
  expect(update).not.toHaveBeenCalled();
  type("short");
  await tick(1_100);
  expect(status()).toBe("saved");
});

test("undoing an edit before it is saved sends nothing", async () => {
  const { type, update, status } = setup();
  type("ab");
  type("a");
  await tick(5_000);
  expect(status()).toBe("saved");
  expect(update).not.toHaveBeenCalled();
});
