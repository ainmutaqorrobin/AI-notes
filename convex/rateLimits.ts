import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

const DAY = 24 * HOUR;

/**
 * Limits on what costs money or can be abused. "PerUser" limits need a key.
 * The others are shared by everyone, for when someone uses many accounts.
 *
 * A token bucket allows `capacity` at once, then refills at `rate` per period.
 *
 * Wrong passwords and codes are limited by Convex Auth, and reset emails to one
 * address in passwordReset.ts.
 */
export const rateLimiter = new RateLimiter(components.rateLimiter, {
  // Every question is paid for.
  questionsPerUser: {
    kind: "token bucket",
    rate: 60,
    period: HOUR,
    capacity: 20,
  },
  questions: { kind: "token bucket", rate: 1000, period: DAY, capacity: 500 },

  // Preparing a note for the AI is cheap, but autosave does it often. Over the
  // limit it waits its turn. Saving itself is never limited.
  indexingPerUser: {
    kind: "token bucket",
    rate: 120,
    period: HOUR,
    capacity: 60,
  },

  signUps: { kind: "token bucket", rate: 50, period: HOUR },
  resetEmails: { kind: "token bucket", rate: 100, period: DAY, capacity: 50 },
});
