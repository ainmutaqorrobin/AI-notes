/** Sends an email through Brevo. This is the only place that knows about it. */
export async function sendEmail(email: {
  to: string;
  subject: string;
  text: string;
}) {
  const apiKey = process.env.BREVO_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from)
    throw new Error("Set BREVO_API_KEY and EMAIL_FROM in Convex to send email");

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sender: { name: "AI Notes", email: from },
      to: [{ email: email.to }],
      subject: email.subject,
      textContent: email.text,
    }),
  });
  if (response.ok) return;

  // Brevo's "code" is a short fixed word. Its message can hold an address.
  const reason = await response.json().catch(() => null);
  throw new Error(`Email refused: ${response.status} ${reason?.code ?? ""}`);
}
