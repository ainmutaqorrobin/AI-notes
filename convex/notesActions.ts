"use node";

import { action, internalAction } from "./_generated/server";
import { generateEmbedding, generateEmbeddings } from "../src/lib/embeddings";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";

/**
 * Older way to create a note, kept for screens that still call it. New code
 * should use the `notes.createNote` mutation.
 *
 * The note is saved first and indexed in the background, so an OpenAI outage
 * cannot stop it from being saved.
 */
export const createNote = action({
  args: {
    title: v.string(),
    body: v.string(),
  },
  returns: v.id("notes"),
  handler: async (ctx, args): Promise<Id<"notes">> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("User must be logged in to create a note");

    return await ctx.runMutation(internal.notes.insertNote, {
      title: args.title,
      body: args.body,
      userId,
    });
  },
});

/** Runs one indexing attempt. Retries are handled by `notes.failIndexing`. */
export const indexNote = internalAction({
  args: {
    noteId: v.id("notes"),
    revision: v.number(),
    attempt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const note = await ctx.runQuery(internal.notes.getNoteToIndex, args);
    if (!note) return null;

    try {
      const embeddings = await generateEmbeddings(
        `${note.title}\n\n${note.body}`
      );
      await ctx.runMutation(internal.notes.finishIndexing, {
        ...args,
        embeddings,
      });
    } catch (error) {
      // Log the reason without the error object, which can contain note text.
      console.error("Indexing failed", {
        ...args,
        reason: error instanceof Error ? error.message : "Unknown error",
      });
      await ctx.runMutation(internal.notes.failIndexing, args);
    }
    return null;
  },
});

/**
 * Finds related notes for a user based on semantic similarity to a query.
 *
 * Steps:
 * 1. Generates an embedding vector from the input query text.
 * 2. Searches the `noteEmbeddings` vector index for the closest matches (filtered by userId).
 * 3. Filters out low-relevance results (score <= 0.3).
 * 4. Retrieves the full note documents using the matched embedding IDs.
 *
 * Returns an array of note documents that are semantically similar to the query.
 */
export const findRelatedNotes = internalAction({
  args: {
    query: v.string(),
    userId: v.id("users"),
  },
  handler: async (ctx, args): Promise<Array<Doc<"notes">>> => {
    const embedding = await generateEmbedding(args.query);

    const results = await ctx.vectorSearch("noteEmbeddings", "by_embedding", {
      vector: embedding,
      limit: 16,
      filter: (query) => query.eq("userId", args.userId),
    });

    const resultsAboveTreshold = results.filter(
      (result) => result._score > 0.3
    );

    const embeddingIds = resultsAboveTreshold.map((result) => result._id);

    const notes = await ctx.runQuery(internal.notes.fetchNotesByEmbeddingIds, {
      embeddingIds,
    });
    return notes;
  },
});
