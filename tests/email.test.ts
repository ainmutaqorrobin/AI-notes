import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { sendEmail } from "../convex/email";

const email = { to: "ana@example.com", subject: "Hello", html: "<p>Hi Ana</p>" };
const queued = () => new Response("{}", { status: 202 });
const status = (code: number) => () => new Response("", { status: code });
const noAnswer = () => {
  throw new TypeError("fetch failed");
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("SEND_JER_TOKEN", "token");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Sends an email while send-jer gives these answers, the last one repeatedly. */
async function sendWith(...answers: (() => Response)[]) {
  let tries = 0;
  vi.stubGlobal("fetch", async () =>
    answers[Math.min(tries++, answers.length - 1)]()
  );
  const sending = sendEmail(email).then(
    () => "sent",
    (error: Error) => error.message
  );
  await vi.runAllTimersAsync();
  return { result: await sending, tries };
}

test("tries again when send-jer is down for a moment", async () => {
  expect(await sendWith(noAnswer, status(502), queued)).toEqual({
    result: "sent",
    tries: 3,
  });
});

test("gives up after three tries", async () => {
  expect(await sendWith(status(503))).toEqual({
    result: "Email not sent: status 503",
    tries: 3,
  });
});

test.each([400, 401, 403, 429])("does not repeat a %i", async (code) => {
  expect(await sendWith(status(code))).toEqual({
    result: `Email not sent: status ${code}`,
    tries: 1,
  });
});

test("only a queued email counts as sent", async () => {
  expect((await sendWith(status(200))).result).toBe("Email not sent: status 200");
});
