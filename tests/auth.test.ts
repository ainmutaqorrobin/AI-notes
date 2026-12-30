import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { rateLimiter } from "../convex/rateLimits";
import { startBackend } from "./setup";

const details = { email: "ana@example.com", password: "correct-password" };
let privateKey: string;

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"]
  )) as CryptoKeyPair;
  const key = new Uint8Array(
    await crypto.subtle.exportKey("pkcs8", pair.privateKey)
  );
  const base64 = btoa(String.fromCharCode(...key));
  privateKey = `-----BEGIN PRIVATE KEY-----\n${base64.replace(/.{64}/g, "$&\n")}\n-----END PRIVATE KEY-----`;
});

beforeEach(() => {
  vi.stubEnv("JWT_PRIVATE_KEY", privateKey);
  vi.stubEnv("CONVEX_SITE_URL", "https://example.convex.site");
  vi.stubEnv("SITE_URL", "https://example.com");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup() {
  const t = startBackend();
  return (flow: "signIn" | "signUp", params = details) =>
    t.action(api.auth.signIn, {
      provider: "password",
      params: { ...params, flow },
    });
}

test("creates an account, then signs in to it", async () => {
  const send = setup();
  expect((await send("signUp")).tokens).toBeTruthy();
  expect((await send("signIn")).tokens).toBeTruthy();
});

test("wrong details are refused without an error", async () => {
  const send = setup();
  await send("signUp");
  expect(await send("signIn", { ...details, password: "wrong-password" })).toEqual({
    tokens: null,
  });
  expect(await send("signIn", { ...details, email: "bo@example.com" })).toEqual({
    tokens: null,
  });
});

test("an email that has an account cannot be used again", async () => {
  const send = setup();
  await send("signUp");
  expect(await send("signUp", { ...details, password: "other-password" })).toEqual({
    tokens: null,
  });
});

test("password guesses are limited, also through creating an account", async () => {
  for (const flow of ["signIn", "signUp"] as const) {
    const send = setup();
    await send("signUp");
    for (let i = 0; i < 10; i++)
      expect(await send(flow, { ...details, password: `wrong-password-${i}` })).toEqual({
        tokens: null,
      });
    // Now even the right password is refused, on both paths.
    await expect(send("signIn")).rejects.toThrow("TooManyFailedAttempts");
    await expect(send("signUp")).rejects.toThrow("too many failed attempts");
  }
});

test("other failures are still errors", async () => {
  const send = setup();
  await expect(send("signUp", { ...details, password: "short" })).rejects.toThrow(
    "Invalid password"
  );
});

/** Like setup, with an account, and with send-jer replaced by a list of emails. */
async function setupReset() {
  vi.stubEnv("SEND_JER_TOKEN", "token");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const emails: { to: string; code: string }[] = [];
  const mailer = { isDown: false };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(url).toBe("https://send-jer.adlee.my/webhook/send-email");
    expect(new Headers(init.headers).get("x-api-key")).toBe("token");
    if (mailer.isDown) return new Response("unauthorized", { status: 401 });
    const { to, subject, body, isHTML } = JSON.parse(init.body as string);
    // send-jer keeps the subject in its log, so the code must not be in it.
    expect(subject).not.toMatch(/\d/);
    expect(isHTML).toBe(true);
    const code = body.match(/>(\d{4})<span[^>]*>(\d{4})</)!.slice(1).join("");
    emails.push({ to, code });
    return Response.json({ success: true, logId: "1" }, { status: 202 });
  });

  const t = startBackend();
  const send = async (params: Record<string, string>) =>
    (await t.action(api.auth.signIn, { provider: "password", params })).tokens ??
    null;
  await send({ ...details, flow: "signUp" });
  const request = (email = details.email) => send({ flow: "reset", email });
  const reset = (code: string, more: Record<string, string> = {}) =>
    send({
      flow: "reset-verification",
      email: details.email,
      newPassword: "brand-new-password",
      code,
      ...more,
    });
  return { t, send, request, reset, emails, mailer };
}

const wrongCode = (code: string) => (code === "00000000" ? "00000001" : "00000000");

test("a reset code sets a new password and signs out other devices", async () => {
  const { t, send, request, reset, emails } = await setupReset();
  expect(await request()).toBeNull();
  expect(emails).toHaveLength(1);
  expect(emails[0].to).toBe(details.email);

  expect(await reset(emails[0].code)).toBeTruthy();
  const sessions = await t.run((ctx) => ctx.db.query("authSessions").collect());
  expect(sessions).toHaveLength(1);
  expect(await send({ ...details, flow: "signIn" })).toBeNull();
  expect(
    await send({ ...details, flow: "signIn", password: "brand-new-password" })
  ).toBeTruthy();

  // It works only once.
  expect(await reset(emails[0].code)).toBeNull();
});

test("an unknown email gets the same reply and no email", async () => {
  const { request, emails } = await setupReset();
  expect(await request("nobody@example.com")).toBeNull();
  expect(emails).toHaveLength(0);
});

test("a wrong, old or someone else's code is refused", async () => {
  const { send, request, reset, emails } = await setupReset();
  await send({ ...details, email: "bo@example.com", flow: "signUp" });
  await request();
  const { code } = emails[0];
  expect(await reset(wrongCode(code))).toBeNull();
  expect(await reset(code, { email: "bo@example.com" })).toBeNull();

  vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ["Date"] });
  expect(await reset(code)).toBeNull();
  expect(await send({ ...details, flow: "signIn" })).toBeTruthy();
});

test("guessing codes is limited, and needs the email", async () => {
  const { send, request, reset, emails } = await setupReset();
  await request();
  const { code } = emails[0];
  await expect(
    send({ flow: "reset-verification", code, newPassword: "brand-new-password" })
  ).rejects.toThrow("Missing email");
  for (let i = 0; i < 10; i++) await reset(wrongCode(code));
  expect(await reset(code)).toBeNull();
});

test("asking for a code cannot be used to sign in with one", async () => {
  const { send, request, emails } = await setupReset();
  await request();
  const { code } = emails[0];
  expect(await send({ flow: "reset", email: details.email, code })).toBeNull();
});

test("one code a minute and five a day are sent", async () => {
  const { request, emails } = await setupReset();
  await request();
  await request();
  expect(emails).toHaveLength(1);
  const start = Date.now();
  vi.useFakeTimers({ now: start, toFake: ["Date"] });
  for (let i = 1; i <= 8; i++) {
    vi.setSystemTime(start + i * 61_000);
    await request();
  }
  expect(emails).toHaveLength(5);
  vi.setSystemTime(start + 25 * 3_600_000);
  await request();
  expect(emails).toHaveLength(6);
});

test("if the email cannot be sent, it says so and can be tried again", async () => {
  const { t, request, emails, mailer } = await setupReset();
  mailer.isDown = true;
  await expect(request()).rejects.toThrow("Email not sent: status 401");
  mailer.isDown = false;
  await request();
  expect(emails).toHaveLength(1);
  expect(
    await t.mutation(internal.passwordReset.reserveEmail, { email: details.email })
  ).toBeNull();
});

test("only so many accounts can be created in an hour", async () => {
  const send = setup();
  for (let i = 0; i < 50; i++)
    await send("signUp", { ...details, email: `person${i}@example.com` });
  await expect(send("signUp")).rejects.toThrow("RateLimited");
  // People who have an account are not affected.
  expect(
    (await send("signIn", { ...details, email: "person0@example.com" })).tokens
  ).toBeTruthy();
}, 30_000);

test("at the shared limit, no reset emails are sent and nobody is revealed", async () => {
  const { t, request, emails } = await setupReset();
  await t.run((ctx) => rateLimiter.limit(ctx, "resetEmails", { count: 50 }));
  await expect(request()).rejects.toThrow("RateLimited");
  await expect(request("nobody@example.com")).rejects.toThrow("RateLimited");
  expect(emails).toHaveLength(0);
});
