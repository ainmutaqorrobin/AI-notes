import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { rateLimiter } from "./rateLimits";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MAX_EMAILS_PER_DAY = 5;

/**
 * Records that a reset code is about to be emailed. Returns null if it must not
 * be sent: there is no such account, or it was sent too many already. Without a
 * limit, anyone could fill someone's inbox and use up the email allowance.
 */
export const reserveEmail = internalMutation({
  args: { email: v.string() },
  returns: v.union(v.id("resetEmails"), v.null()),
  handler: async (ctx, { email }) => {
    // Checked before looking for the account, so that the error does not reveal
    // whether there is one.
    await rateLimiter.check(ctx, "resetEmails", { throws: true });

    const account = await ctx.db
      .query("authAccounts")
      .withIndex("providerAndAccountId", (q) =>
        q.eq("provider", "password").eq("providerAccountId", email)
      )
      .unique();
    if (!account) return null;

    const now = Date.now();
    const sent = await ctx.db
      .query("resetEmails")
      .withIndex("by_email", (q) => q.eq("email", email))
      .collect();
    const recent = [];
    for (const item of sent) {
      if (item.sentAt > now - DAY) recent.push(item.sentAt);
      else await ctx.db.delete(item._id);
    }
    if (recent.length >= MAX_EMAILS_PER_DAY) return null;
    if (recent.some((sentAt) => sentAt > now - MINUTE)) return null;

    await rateLimiter.limit(ctx, "resetEmails");
    return await ctx.db.insert("resetEmails", { email, sentAt: now });
  },
});

/** Forgets an email that could not be sent, so trying again works at once. */
export const releaseEmail = internalMutation({
  args: { id: v.id("resetEmails") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id);
    return null;
  },
});
