const SECOND = 1000;
const TIMEOUT = 8 * SECOND;
/** How long to wait before the second and third try. Someone is watching. */
const RETRY_WAITS = [1 * SECOND, 3 * SECOND];

type Email = { to: string; subject: string; text: string };

/**
 * Sends an email through send-jer. This is the only place that knows about it.
 *
 * If send-jer is down or too slow, it tries again, then throws. A slow try may
 * have worked after all, so the same email can arrive twice.
 */
export async function sendEmail(email: Email) {
  const token = process.env.SEND_JER_TOKEN;
  if (!token) throw new Error("Set SEND_JER_TOKEN in Convex to send email");

  for (let attempt = 0; ; attempt++) {
    const problem = await trySending(email, token);
    if (!problem) return;
    if (!problem.isTemporary || attempt === RETRY_WAITS.length)
      throw new Error(`Email not sent: ${problem.reason}`);
    console.warn(`Email try ${attempt + 1} failed: ${problem.reason}`);
    await new Promise((resolve) => setTimeout(resolve, RETRY_WAITS[attempt]));
  }
}

/** Returns what went wrong, or null if send-jer took the email. */
async function trySending({ to, subject, text }: Email, token: string) {
  let status: number;
  try {
    const response = await fetch(
      "https://send-jer.adlee.my/webhook/send-email",
      {
        method: "POST",
        headers: { "x-api-key": token, "content-type": "application/json" },
        body: JSON.stringify({ to, subject, body: text, isHTML: false }),
        signal: AbortSignal.timeout(TIMEOUT),
      }
    );
    status = response.status;
  } catch (error) {
    return { reason: `no answer (${error})`, isTemporary: true };
  }
  // 202 means queued. If delivery then fails, only send-jer's log says so.
  // Any other success did not come from its API, such as a page it moved to.
  if (status === 202) return null;

  // Trying again does not help with 401 (wrong token), 403 (account not
  // approved) or 429 (monthly limit reached).
  return { reason: `status ${status}`, isTemporary: status >= 500 };
}
