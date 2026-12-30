import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { Id } from "../convex/_generated/dataModel";
import { generateEmbedding, generateEmbeddings } from "../src/lib/embeddings";
import { startBackend } from "./setup";

vi.mock("../src/lib/embeddings", () => ({
  generateEmbeddings: vi.fn(),
  generateEmbedding: vi.fn(),
}));

const vector = Array.from({ length: 1536 }, () => 0.1);

async function setup() {
  const t = startBackend();
  const signUp = async () => {
    const userId = await t.run((ctx) => ctx.db.insert("users", {}));
    return { userId, as: t.withIdentity({ subject: `${userId}|session` }) };
  };
  const read = (id: Id<"notes">) => t.run((ctx) => ctx.db.get(id));
  const indexed = () =>
    t.run(async (ctx) =>
      (await ctx.db.query("noteEmbeddings").collect()).map((e) => e.content)
    );
  /** Moves the clock and waits for the jobs that became due, chains included. */
  const advance = async (ms: number) => {
    vi.advanceTimersByTime(ms);
    for (let i = 0; i < 4; i++) {
      await t.finishInProgressScheduledFunctions();
      vi.advanceTimersByTime(1);
    }
    await t.finishInProgressScheduledFunctions();
  };
  return { t, alice: await signUp(), bob: await signUp(), read, indexed, advance };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(generateEmbedding).mockResolvedValue(vector);
  vi.mocked(generateEmbeddings)
    .mockReset()
    .mockImplementation(async (text) => [{ content: text, embedding: vector }]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("saves at once and indexes after a pause", async () => {
  const { alice, read, indexed, advance } = await setup();
  const id = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "B",
  });
  expect(await read(id)).toMatchObject({ revision: 1, indexStatus: "pending" });

  await advance(9_000);
  expect(generateEmbeddings).not.toHaveBeenCalled();
  await advance(1_500);
  expect(await read(id)).toMatchObject({ indexStatus: "ready" });
  expect(await indexed()).toEqual(["T\n\nB"]);
});

test("several quick edits are indexed once, with the last text", async () => {
  const { alice, indexed, advance } = await setup();
  const noteId = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "0",
  });
  for (let i = 1; i <= 3; i++) {
    await advance(2_000);
    await alice.as.mutation(api.notes.updateNote, {
      noteId,
      title: "T",
      body: `${i}`,
      baseRevision: i,
    });
  }
  await advance(11_000);
  expect(generateEmbeddings).toHaveBeenCalledTimes(1);
  expect(await indexed()).toEqual(["T\n\n3"]);
});

test("a new note is saved when OpenAI is down", async () => {
  vi.mocked(generateEmbeddings).mockRejectedValue(new Error("no credit"));
  const { alice, read, advance } = await setup();
  const id = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "B",
  });
  expect(await read(id)).toMatchObject({ body: "B", indexStatus: "pending" });

  await advance(11_000);
  expect(await read(id)).toMatchObject({ indexAttempt: 2 });
  await advance(16_000);
  await advance(61_000);
  expect(await read(id)).toMatchObject({ body: "B", indexStatus: "failed" });
  await advance(30 * 60_000);
  expect(generateEmbeddings).toHaveBeenCalledTimes(3);
});

test("a failed attempt recovers on retry", async () => {
  vi.mocked(generateEmbeddings).mockRejectedValueOnce(new Error("timeout"));
  const { alice, read, advance } = await setup();
  const id = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "B",
  });
  await advance(10_500);
  await advance(16_000);
  expect(await read(id)).toMatchObject({ indexStatus: "ready" });
});

test("a job that never reports back is ended by the timeout", async () => {
  const { t, alice, read, advance } = await setup();
  const id = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "B",
  });
  // The action exits without reporting, as it would after a crash.
  await t.run((ctx) => ctx.db.patch(id, { indexAttempt: 3 }));
  await t.mutation(internal.notes.startIndexing, {
    noteId: id,
    revision: 1,
    attempt: 3,
  });
  await t.run((ctx) => ctx.db.patch(id, { deletedAt: 1 }));
  await advance(1);
  await t.run((ctx) => ctx.db.patch(id, { deletedAt: undefined }));
  expect(await read(id)).toMatchObject({ indexStatus: "pending" });

  await advance(12 * 60_000);
  expect(await read(id)).toMatchObject({ indexStatus: "failed" });
});

test("a late result for an old revision is ignored", async () => {
  const { t, alice, read, indexed } = await setup();
  const noteId = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "old",
  });
  await alice.as.mutation(api.notes.updateNote, {
    noteId,
    title: "T",
    body: "new",
    baseRevision: 1,
  });
  await t.mutation(internal.notes.finishIndexing, {
    noteId,
    revision: 1,
    attempt: 1,
    embeddings: [{ content: "old", embedding: vector }],
  });
  expect(await indexed()).toEqual([]);
  expect(await read(noteId)).toMatchObject({ indexStatus: "pending" });
});

test("a save based on an old revision is refused", async () => {
  const { alice, read } = await setup();
  const noteId = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "B",
  });
  const save = (body: string) =>
    alice.as.mutation(api.notes.updateNote, {
      noteId,
      title: "T",
      body,
      baseRevision: 1,
    });
  expect(await save("tab one")).toEqual({ revision: 2 });
  await expect(save("tab two")).rejects.toThrow("CONFLICT");
  expect(await read(noteId)).toMatchObject({ body: "tab one" });
});

test("a note from before this change can be edited and is re-indexed", async () => {
  const { t, alice, read, indexed, advance } = await setup();
  const noteId = await t.run(async (ctx) => {
    const id = await ctx.db.insert("notes", {
      title: "T",
      body: "old",
      userId: alice.userId,
    });
    await ctx.db.insert("noteEmbeddings", {
      content: "old",
      embedding: vector,
      noteId: id,
      userId: alice.userId,
    });
    return id;
  });
  const edit = (body: string) =>
    alice.as.mutation(api.notes.updateNote, {
      noteId,
      title: "T",
      body,
      baseRevision: 0,
    });
  expect(await edit("old")).toEqual({ revision: 0 });
  expect(await edit("new")).toEqual({ revision: 1 });
  await advance(11_000);
  expect(await read(noteId)).toMatchObject({ indexStatus: "ready" });
  expect(await indexed()).toEqual(["T\n\nnew"]);
});

test("a deleted note is hidden, can be restored, and is then indexed", async () => {
  const { t, alice, read, advance } = await setup();
  const noteId = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "B",
  });
  await alice.as.mutation(api.notes.deleteNote, { noteId });
  expect(await alice.as.query(api.notes.getUserNotes)).toEqual([]);
  await advance(11_000);
  expect(generateEmbeddings).not.toHaveBeenCalled();

  await alice.as.mutation(api.notes.restoreNote, { noteId });
  await advance(120_000);
  expect(await read(noteId)).toMatchObject({ indexStatus: "ready" });

  // Indexed and then deleted: the AI must not find it either.
  const find = () =>
    t.action(internal.notesActions.findRelatedNotes, {
      query: "q",
      userId: alice.userId,
    });
  expect(await find()).toHaveLength(1);
  await alice.as.mutation(api.notes.deleteNote, { noteId });
  expect(await find()).toEqual([]);
});

test("a deleted note and its index are removed for good", async () => {
  const { alice, read, indexed, advance } = await setup();
  const noteId = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "B",
  });
  await advance(11_000);
  await alice.as.mutation(api.notes.deleteNote, { noteId });
  await advance(61_000);
  expect(await read(noteId)).toBeNull();
  expect(await indexed()).toEqual([]);
});

test("restoring and deleting again restarts the removal delay", async () => {
  const { alice, read, advance } = await setup();
  const noteId = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "B",
  });
  await alice.as.mutation(api.notes.deleteNote, { noteId });
  await advance(40_000);
  await alice.as.mutation(api.notes.restoreNote, { noteId });
  await alice.as.mutation(api.notes.deleteNote, { noteId });
  await advance(30_000);
  expect(await read(noteId)).not.toBeNull();
  await advance(31_000);
  expect(await read(noteId)).toBeNull();
});

test("other users and signed-out visitors cannot touch a note", async () => {
  const { t, alice, bob, read } = await setup();
  const noteId = await alice.as.mutation(api.notes.createNote, {
    title: "T",
    body: "B",
  });
  const edit = { noteId, title: "x", body: "x", baseRevision: 1 };

  expect(await bob.as.query(api.notes.getUserNotes)).toEqual([]);
  for (const [who, code] of [
    [bob.as, "NOT_FOUND"],
    [t, "UNAUTHENTICATED"],
  ] as const) {
    await expect(who.mutation(api.notes.updateNote, edit)).rejects.toThrow(code);
    await expect(
      who.mutation(api.notes.deleteNote, { noteId })
    ).rejects.toThrow(code);
    await expect(
      who.mutation(api.notes.restoreNote, { noteId })
    ).rejects.toThrow(code);
  }
  expect(await read(noteId)).toMatchObject({ body: "B", revision: 1 });
});

test("empty and oversized notes are refused", async () => {
  const { alice } = await setup();
  const create = (title: string, body: string) =>
    alice.as.mutation(api.notes.createNote, { title, body });
  await expect(create(" ", "\n")).rejects.toThrow("EMPTY_NOTE");
  await expect(create("T", "a".repeat(100_001))).rejects.toThrow("TOO_LONG");
  await create("", "body only");
});

test("indexing waits when one person makes too many changes, saving does not", async () => {
  const { alice, bob, read, advance } = await setup();
  const note = { title: "T", body: "B" };
  const ids: Id<"notes">[] = [];
  for (let i = 0; i < 61; i++)
    ids.push(await alice.as.mutation(api.notes.createNote, note));
  const bobs = await bob.as.mutation(api.notes.createNote, note);

  await advance(11_000);
  const waiting = async () =>
    (await Promise.all(ids.map(read))).filter((n) => n?.indexStatus === "pending");
  expect(await waiting()).toHaveLength(1);
  expect(await read(bobs)).toMatchObject({ indexStatus: "ready" });

  await advance(60_000);
  expect(await waiting()).toHaveLength(0);
});
