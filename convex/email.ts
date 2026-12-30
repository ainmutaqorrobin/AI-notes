/** Sends an email through send-jer. This is the only place that knows about it. */
export async function sendEmail(email: {
  to: string;
  subject: string;
  text: string;
}) {
  const token = process.env.SEND_JER_TOKEN;
  if (!token) throw new Error("Set SEND_JER_TOKEN in Convex to send email");

  const response = await fetch("https://send-jer.adlee.my/webhook/send-email", {
    method: "POST",
    headers: { "x-api-key": token, "content-type": "application/json" },
    body: JSON.stringify({
      to: email.to,
      subject: email.subject,
      body: email.text,
      isHTML: false,
    }),
  });
  // Accepted means queued. If delivery then fails, only send-jer's log says so.
  if (response.ok) return;

  // 401: wrong token. 403: account not approved. 429: monthly limit reached.
  throw new Error(`Email refused: ${response.status}`);
}
