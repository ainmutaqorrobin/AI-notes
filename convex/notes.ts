import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  MutationCtx,
  query,
  QueryCtx,
} from "./_generated/server";

const MAX_TITLE_LENGTH = 500;
const MAX_BODY_LENGTH = 100_000;

/** Wait for a pause in editing, so autosave does not pay for every keystroke. */
const INDEX_DELAY_MS = 10_000;
const MAX_INDEX_ATTEMPTS = 3;
/** Wait before the second and third attempts. */
const RETRY_DELAYS_MS = [15_000, 60_000];
/** Longer than a Convex action can run, so a live attempt is never cut off. */
const INDEX_TIMEOUT_MS = 11 * 60_000;

/** Longer than the Undo message is shown, to allow for a slow connection. */
const PURGE_DELAY_MS = 60_000;

async function requireUserId(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError({ code: "UNAUTHENTICATED" });
  return userId;
}

/** Another user's note is reported as missing, so its existence is not revealed. */
async function requireOwnNote(ctx: QueryCtx, noteId: Id<"notes">) {
  const userId = await requireUserId(ctx);
  const note = await ctx.db.get(noteId);
  if (!note || note.userId !== userId)
    throw new ConvexError({ code: "NOT_FOUND" });
  return note;
}

function checkLength(title: string, body: string) {
  if (title.length > MAX_TITLE_LENGTH || body.length > MAX_BODY_LENGTH)
    throw new ConvexError({
      code: "TOO_LONG",
      maxTitleLength: MAX_TITLE_LENGTH,
      maxBodyLength: MAX_BODY_LENGTH,
    });
}

async function insertPendingNote(
  ctx: MutationCtx,
  note: { title: string; body: string; userId: Id<"users"> },
  indexDelayMs: number
) {
  if (!note.title.trim() && !note.body.trim())
    throw new ConvexError({ code: "EMPTY_NOTE" });
  checkLength(note.title, note.body);

  const noteId = await ctx.db.insert("notes", {
    title: note.title,
    body: note.body,
    userId: note.userId,
    updatedAt: Date.now(),
    revision: 1,
    indexStatus: "pending",
    indexAttempt: 1,
  });
  await ctx.scheduler.runAfter(indexDelayMs, internal.notes.startIndexing, {
    noteId,
    revision: 1,
    attempt: 1,
  });
  return noteId;
}

export const getUserNotes = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const notes = await ctx.db
      .query("notes")
      .withIndex("by_userId", (query) => query.eq("userId", userId))
      .order("asc")
      .collect();
    return notes.filter((note) => note.deletedAt === undefined);
  },
});

export const createNote = mutation({
  args: { title: v.string(), body: v.string() },
  returns: v.id("notes"),
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    return await insertPendingNote(ctx, { ...args, userId }, INDEX_DELAY_MS);
  },
});

/** Used by the older create action, which sends a finished note. */
export const insertNote = internalMutation({
  args: { title: v.string(), body: v.string(), userId: v.id("users") },
  returns: v.id("notes"),
  handler: async (ctx, args) => await insertPendingNote(ctx, args, 0),
});

/**
 * Saves an edit. `baseRevision` is the revision the edit was made on (0 for a
 * note that has none). If the note has moved on, for example in another tab,
 * the save is refused with CONFLICT instead of overwriting the newer text.
 */
export const updateNote = mutation({
  args: {
    noteId: v.id("notes"),
    title: v.string(),
    body: v.string(),
    baseRevision: v.number(),
  },
  returns: v.object({ revision: v.number() }),
  handler: async (ctx, args) => {
    const note = await requireOwnNote(ctx, args.noteId);
    if (note.deletedAt !== undefined)
      throw new ConvexError({ code: "NOT_FOUND" });

    const currentRevision = note.revision ?? 0;
    const unchanged = note.title === args.title && note.body === args.body;
    // Editing a note is also how its owner retries failed indexing, but saving
    // the same text again is not an edit.
    if (unchanged) return { revision: currentRevision };

    if (args.baseRevision !== currentRevision)
      throw new ConvexError({ code: "CONFLICT", currentRevision });
    checkLength(args.title, args.body);

    const revision = currentRevision + 1;
    await ctx.db.patch(note._id, {
      title: args.title,
      body: args.body,
      updatedAt: Date.now(),
      revision,
      indexStatus: "pending",
      indexAttempt: 1,
    });
    // Jobs from earlier revisions see the new revision and stop by themselves.
    await ctx.scheduler.runAfter(INDEX_DELAY_MS, internal.notes.startIndexing, {
      noteId: note._id,
      revision,
      attempt: 1,
    });
    return { revision };
  },
});

/** Hides a note at once and removes it for good after a short delay. */
export const deleteNote = mutation({
  args: { noteId: v.id("notes") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const note = await requireOwnNote(ctx, args.noteId);
    if (note.deletedAt !== undefined) return null;

    const deletedAt = Date.now();
    await ctx.db.patch(note._id, { deletedAt });
    await ctx.scheduler.runAfter(PURGE_DELAY_MS, internal.notes.purgeNote, {
      noteId: note._id,
      deletedAt,
    });
    return null;
  },
});

export const restoreNote = mutation({
  args: { noteId: v.id("notes") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const note = await requireOwnNote(ctx, args.noteId);
    if (note.deletedAt === undefined) return null;

    await ctx.db.patch(note._id, { deletedAt: undefined });

    // Indexing stops while a note is deleted, so pick it up again.
    if (note.indexStatus === "pending") {
      await ctx.db.patch(note._id, { indexAttempt: 1 });
      await ctx.scheduler.runAfter(0, internal.notes.startIndexing, {
        noteId: note._id,
        revision: note.revision ?? 0,
        attempt: 1,
      });
    }
    return null;
  },
});

export const purgeNote = internalMutation({
  args: { noteId: v.id("notes"), deletedAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const note = await ctx.db.get(args.noteId);
    // A different time means the note was restored, then deleted again.
    if (!note || note.deletedAt !== args.deletedAt) return null;

    await deleteEmbeddings(ctx, note._id);
    await ctx.db.delete(note._id);
    return null;
  },
});

async function deleteEmbeddings(ctx: MutationCtx, noteId: Id<"notes">) {
  const embeddings = await ctx.db
    .query("noteEmbeddings")
    .withIndex("by_noteId", (query) => query.eq("noteId", noteId))
    .collect();
  for (const embedding of embeddings) {
    await ctx.db.delete(embedding._id);
  }
}

/*
 * Background indexing
 *
 * startIndexing -> notesActions.indexNote -> finishIndexing or failIndexing
 *
 * Every step names the revision and attempt it belongs to. A step whose attempt
 * is no longer the current one does nothing, so late results are harmless.
 */

const attemptArgs = {
  noteId: v.id("notes"),
  revision: v.number(),
  attempt: v.number(),
};

async function getCurrentAttempt(
  ctx: QueryCtx,
  args: { noteId: Id<"notes">; revision: number; attempt: number }
) {
  const note = await ctx.db.get(args.noteId);
  const isCurrent =
    note !== null &&
    note.deletedAt === undefined &&
    note.indexStatus === "pending" &&
    (note.revision ?? 0) === args.revision &&
    note.indexAttempt === args.attempt;
  return isCurrent ? note : null;
}

export const startIndexing = internalMutation({
  args: attemptArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!(await getCurrentAttempt(ctx, args))) return null;

    await ctx.scheduler.runAfter(0, internal.notesActions.indexNote, args);
    // Convex runs an action at most once. If it dies without reporting back,
    // this makes sure the note does not stay "pending" forever.
    await ctx.scheduler.runAfter(
      INDEX_TIMEOUT_MS,
      internal.notes.failIndexing,
      args
    );
    return null;
  },
});

export const getNoteToIndex = internalQuery({
  args: attemptArgs,
  handler: async (ctx, args): Promise<Doc<"notes"> | null> =>
    await getCurrentAttempt(ctx, args),
});

export const finishIndexing = internalMutation({
  args: {
    ...attemptArgs,
    embeddings: v.array(
      v.object({ embedding: v.array(v.float64()), content: v.string() })
    ),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const note = await getCurrentAttempt(ctx, args);
    if (!note) return null;

    await deleteEmbeddings(ctx, note._id);
    for (const { content, embedding } of args.embeddings) {
      await ctx.db.insert("noteEmbeddings", {
        content,
        embedding,
        noteId: note._id,
        userId: note.userId,
      });
    }
    await ctx.db.patch(note._id, { indexStatus: "ready" });
    return null;
  },
});

export const failIndexing = internalMutation({
  args: attemptArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    const note = await getCurrentAttempt(ctx, args);
    if (!note) return null;

    if (args.attempt >= MAX_INDEX_ATTEMPTS) {
      await ctx.db.patch(note._id, { indexStatus: "failed" });
      return null;
    }

    const attempt = args.attempt + 1;
    await ctx.db.patch(note._id, { indexAttempt: attempt });
    await ctx.scheduler.runAfter(
      RETRY_DELAYS_MS[args.attempt - 1],
      internal.notes.startIndexing,
      { noteId: note._id, revision: args.revision, attempt }
    );
    return null;
  },
});

export const fetchNotesByEmbeddingIds = internalQuery({
  args: {
    embeddingIds: v.array(v.id("noteEmbeddings")),
  },
  handler: async (ctx, args) => {
    const embeddings = [];

    for (const id of args.embeddingIds) {
      const embedding = await ctx.db.get(id);
      if (embedding !== null) {
        embeddings.push(embedding);
      }
    }

    const uniqueNoteIds = [
      ...new Set(embeddings.map((embedding) => embedding.noteId)),
    ];

    const results = [];
    for (const id of uniqueNoteIds) {
      const note = await ctx.db.get(id);
      if (note !== null && note.deletedAt === undefined) {
        results.push(note);
      }
    }

    return results;
  },
});
