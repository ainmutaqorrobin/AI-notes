import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const schema = defineSchema({
  ...authTables,

  notes: defineTable({
    title: v.string(),
    body: v.string(),
    userId: v.id("users"),

    // Notes created before these fields existed do not have them, so they must
    // stay optional. Such a note counts as revision 0 and already indexed.
    updatedAt: v.optional(v.number()),
    revision: v.optional(v.number()),
    indexStatus: v.optional(
      v.union(v.literal("pending"), v.literal("ready"), v.literal("failed"))
    ),
    indexAttempt: v.optional(v.number()),
    // Set while a deleted note can still be restored.
    deletedAt: v.optional(v.number()),
  }).index("by_userId", ["userId"]),

  // Password reset emails of the last day, to limit how many are sent.
  resetEmails: defineTable({
    email: v.string(),
    sentAt: v.number(),
  }).index("by_email", ["email"]),

  noteEmbeddings: defineTable({
    content: v.string(),
    embedding: v.array(v.float64()),
    noteId: v.id("notes"),
    userId: v.id("users"),
  })
    .index("by_noteId", ["noteId"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: 1536,
      filterFields: ["userId"],
    }),
});

export default schema;
