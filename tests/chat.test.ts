import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rateLimiter } from "../convex/rateLimits";
import { getProblemText } from "../src/lib/chat";
import { startBackend } from "./setup";

/*
 * These tests run the real AI SDK and replace only the network. They check what
 * is sent to OpenAI as well as what comes back to the browser.
 */

const vector = Array.from({ length: 1536 }, () => 0.1);

type Event = { type: string; [key: string]: unknown };

const created: Event = {
  type: "response.created",
  response: { id: "r", created_at: 1, model: "m", service_tier: null },
};
const completed: Event = {
  type: "response.completed",
  response: {
    incomplete_details: null,
    service_tier: null,
    usage: {
      input_tokens: 1,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens: 1,
      output_tokens_details: { reasoning_tokens: 0 },
    },
  },
};

function searchReply(): Event[] {
  const item = {
    type: "function_call",
    id: "fc_1",
    call_id: "call_1",
    name: "findRelatedNotes",
  };
  const args = JSON.stringify({ query: "favourite colour" });
  return [
    created,
    {
      type: "response.output_item.added",
      output_index: 0,
      item: { ...item, arguments: "" },
    },
    {
      type: "response.function_call_arguments.delta",
      item_id: "fc_1",
      output_index: 0,
      delta: args,
    },
    {
      type: "response.output_item.done",
      output_index: 0,
      item: { ...item, arguments: args, status: "completed" },
    },
    completed,
  ];
}

function textReply(text: string): Event[] {
  const item = { type: "message", id: "msg_1" };
  return [
    created,
    { type: "response.output_item.added", output_index: 0, item },
    { type: "response.output_text.delta", item_id: "msg_1", delta: text },
    { type: "response.output_item.done", output_index: 0, item },
    completed,
  ];
}

const sse = (events: Event[]) =>
  new Response(
    events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
    { headers: { "Content-Type": "text/event-stream" } }
  );

/** Sends a chat message, with OpenAI answering with `replies` in order. */
async function ask(replies: Response[], messages: unknown[] = [question]) {
  const requests: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    if (String(url).endsWith("/embeddings"))
      return Response.json({
        data: [{ embedding: vector }],
        usage: { prompt_tokens: 1 },
      });
    expect(String(url)).toBe("https://api.openai.com/v1/responses");
    requests.push(body);
    return replies.shift() ?? Response.error();
  });

  const t = startBackend();
  const userId = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {});
    const noteId = await ctx.db.insert("notes", {
      title: "Colours",
      body: "SECRET pink",
      userId,
    });
    await ctx.db.insert("noteEmbeddings", {
      content: "SECRET pink",
      embedding: vector,
      noteId,
      userId,
    });
    return userId;
  });

  const response = await t
    .withIdentity({ subject: `${userId}|session` })
    .fetch("/api/chat", { method: "POST", body: JSON.stringify({ messages }) });
  const raw = await response.text();
  const chunks = raw
    .split("\n\n")
    .filter((line) => line.startsWith("data: {"))
    .map((line) => JSON.parse(line.slice(6)) as Event);
  return { response, raw, chunks, requests };
}

const question = {
  id: "1",
  role: "user",
  parts: [{ type: "text", text: "What is my favourite colour?" }],
};
const text = (chunks: Event[]) =>
  chunks
    .filter((chunk) => chunk.type === "text-delta")
    .map((chunk) => chunk.delta)
    .join("");
const types = (chunks: Event[]) => chunks.map((chunk) => chunk.type);
const logged = () => JSON.stringify(vi.mocked(console.error).mock.calls);

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("searches the notes, then answers from them", async () => {
  const { response, chunks, requests } = await ask([
    sse(searchReply()),
    sse(textReply("It is pink.")),
  ]);

  expect(response.status).toBe(200);
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
  expect(text(chunks)).toBe("It is pink.");
  expect(types(chunks)).toContain("tool-output-available");
  expect(types(chunks)).not.toContain("error");

  expect(requests).toHaveLength(2);
  expect(requests[0]).toMatchObject({
    model: "gpt-6-luna",
    stream: true,
    tools: [
      {
        type: "function",
        name: "findRelatedNotes",
        parameters: {
          properties: { query: { type: "string" } },
          required: ["query"],
        },
      },
    ],
  });
  expect(JSON.stringify(requests[0].input)).toContain("search through the user");
  expect(JSON.stringify(requests[1].input)).toContain("SECRET pink");
});

test("uses the configured model and adds no settings of its own", async () => {
  vi.stubEnv("OPENAI_CHAT_MODEL", "another-model");
  const { requests } = await ask([sse(textReply("Hi"))]);
  expect(requests[0].model).toBe("another-model");
  expect(requests[0]).not.toHaveProperty("temperature");
  expect(requests[0]).not.toHaveProperty("top_p");
});

test("reasoning is kept between steps but not sent to the browser", async () => {
  const item = { type: "reasoning", id: "rs_1", encrypted_content: null };
  const [first, ...rest] = searchReply();
  const { chunks, raw, requests } = await ask([
    sse([
      first,
      { type: "response.output_item.added", output_index: 0, item },
      {
        type: "response.output_item.done",
        output_index: 0,
        item: { ...item, summary: [] },
      },
      ...rest,
    ]),
    sse(textReply("It is pink.")),
  ]);
  expect(text(chunks)).toBe("It is pink.");
  expect(JSON.stringify(requests[1].input)).toContain("rs_1");
  expect(raw).not.toContain("rs_1");
});

test("stops after three steps, even if the model keeps searching", async () => {
  const { chunks, requests } = await ask(
    Array.from({ length: 6 }, () => sse(searchReply()))
  );
  expect(requests).toHaveLength(3);
  expect(chunks).toContainEqual({ type: "error", errorText: "Empty reply" });
});

test("an empty reply is an error", async () => {
  const { chunks } = await ask([sse([created, completed])]);
  expect(chunks).toContainEqual({ type: "error", errorText: "Empty reply" });
  expect(logged()).toContain("Empty reply");
});

test("a refused request is reported without leaking details", async () => {
  const { chunks, raw } = await ask([
    Response.json(
      {
        error: {
          message: "The model `gpt-4.1-mini` has been deprecated",
          type: "invalid_request_error",
          param: null,
          code: "model_not_found",
        },
      },
      { status: 404 }
    ),
  ]);
  expect(types(chunks).filter((type) => type === "error")).toHaveLength(1);
  expect(raw).not.toContain("deprecated");
  expect(logged()).toContain("has been deprecated");
  expect(logged()).toContain("404");
});

test("an error inside a successful stream is reported once", async () => {
  const { chunks } = await ask([
    sse([
      created,
      {
        type: "error",
        sequence_number: 1,
        error: {
          type: "insufficient_quota",
          code: "insufficient_quota",
          message: "You exceeded your current quota",
          param: null,
        },
      },
    ]),
  ]);
  expect(types(chunks).filter((type) => type === "error")).toHaveLength(1);
  expect(logged()).toContain("exceeded your current quota");
});

test("note text never reaches the logs when an answer fails", async () => {
  await ask([
    sse(searchReply()),
    Response.json({ error: { message: "Bad request" } }, { status: 400 }),
  ]);
  expect(logged()).toContain("Bad request");
  expect(logged()).not.toContain("SECRET");
  expect(logged()).not.toContain("favourite colour");
});

test("a question after a failed search still works", async () => {
  const { chunks } = await ask(
    [sse(textReply("Hi"))],
    [
      question,
      {
        id: "2",
        role: "assistant",
        parts: [
          { type: "step-start" },
          {
            type: "tool-findRelatedNotes",
            toolCallId: "c",
            state: "input-available",
            input: { query: "q" },
          },
        ],
      },
      { ...question, id: "3" },
    ]
  );
  expect(text(chunks)).toBe("Hi");
});

test("signed-out visitors are refused before any OpenAI call", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  const response = await startBackend().fetch("/api/chat", {
    method: "POST",
    body: JSON.stringify({ messages: [question] }),
  });
  expect(response.status).toBe(401);
  expect(fetchSpy).not.toHaveBeenCalled();
});

test("too many questions are refused before anything is paid for", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const send = async (used: "own" | "shared") => {
    const t = startBackend();
    const userId = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", {});
      if (used === "own")
        await rateLimiter.limit(ctx, "questionsPerUser", { key: userId, count: 20 });
      else await rateLimiter.limit(ctx, "questions", { count: 500 });
      return userId;
    });
    return await t
      .withIdentity({ subject: `${userId}|session` })
      .fetch("/api/chat", {
        method: "POST",
        body: JSON.stringify({ messages: [question] }),
      });
  };
  for (const used of ["own", "shared"] as const) {
    const response = await send(used);
    expect(response.status).toBe(429);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(getProblemText(new Error(await response.text()))).toContain("a lot of");
  }
  expect(fetchSpy).not.toHaveBeenCalled();
});
