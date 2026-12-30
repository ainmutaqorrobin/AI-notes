/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.*s");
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

afterEach(() => vi.unstubAllEnvs());

function setup() {
  const t = convexTest(schema, modules);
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

test("other failures are still errors", async () => {
  const send = setup();
  await expect(send("signUp", { ...details, password: "short" })).rejects.toThrow(
    "Invalid password"
  );
});
