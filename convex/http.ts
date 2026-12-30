import { httpRouter } from "convex/server";
import { auth } from "./auth";
import { httpAction } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import {
  APICallError,
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
  UIMessage,
  UIMessageChunk,
} from "ai";
import { openai } from "@ai-sdk/openai";
import { z } from "zod";
import { internal } from "./_generated/api";
import { rateLimiter } from "./rateLimits";

/** Change it with the OPENAI_CHAT_MODEL variable in the Convex dashboard. */
const DEFAULT_CHAT_MODEL = "gpt-6-luna";
/** One step to search, one to refine the search, one to answer. */
const MAX_STEPS = 3;

const http = httpRouter();

auth.addHttpRoutes(http);

http.route({
  path: "/api/chat",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const userId = await getAuthUserId(ctx);
    if (!userId)
      return Response.json({ error: "Unauthorized" }, { status: 401 });

    const own = await rateLimiter.limit(ctx, "questionsPerUser", {
      key: userId,
    });
    const isAllowed = own.ok && (await rateLimiter.limit(ctx, "questions")).ok;
    if (!isAllowed) {
      console.warn("Chat refused: too many questions", { userId, shared: own.ok });
      // Without this header, the browser hides the reply from the page.
      return new Response("TOO_MANY_QUESTIONS", {
        status: 429,
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    }

    const { messages }: { messages: UIMessage[] } = await req.json();

    const lastMessages = messages.slice(-10);

    const modelName = process.env.OPENAI_CHAT_MODEL || DEFAULT_CHAT_MODEL;
    console.log("Chat request", { model: modelName });

    const result = streamText({
      model: openai(modelName),
      stopWhen: isStepCount(MAX_STEPS),
      instructions: `You are a helpful assistant that can search through the user's notes.
      Use the information from the notes to answer questions and provide insights.
      If the requested information is not available, respond with "Sorry, I can't find that information in your notes".
      You can use markdown formatting like links, bullet points, numbered lists, and bold text.
      You have to provide links (if you found) to relevant notes using this relative URL structure (omit the base URL): '/notes?noteId=<note-id>'.
      Keep your responses concise and to the point.`,
      messages: await convertToModelMessages(lastMessages, {
        // A search that was interrupted must not block later questions.
        ignoreIncompleteToolCalls: true,
      }),
      tools: {
        findRelatedNotes: tool({
          description:
            "Retrieve relevant notes from the database based on the user's query",
          inputSchema: z.object({
            query: z.string().describe("The user's query"),
          }),
          execute: async ({ query }) => {
            const relatedNotes = await ctx.runAction(
              internal.notesActions.findRelatedNotes,
              {
                query,
                userId,
              },
            );

            return relatedNotes.map((note) => ({
              id: note._id,
              title: note.title,
              body: note.body,
              creationTime: note._creationTime,
            }));
          },
        }),
      },
      onError({ error }) {
        logChatError(modelName, error);
      },
    });

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        // The browser sends its messages back with the next question. OpenAI
        // refuses reasoning whose reply was cut off, so keep it out of them.
        sendReasoning: false,
      }).pipeThrough(failOnEmptyReply(modelName)),
      headers: new Headers({
        "Access-Control-Allow-Origin": "*",
        Vary: "origin",
      }),
    });
  }),
});

http.route({
  path: "/api/chat",
  method: "OPTIONS",
  handler: httpAction(async (_, request) => {
    const headers = request.headers;
    if (
      headers.get("Origin") !== null &&
      headers.get("Access-Control-Request-Method") !== null &&
      headers.get("Access-Control-Request-Headers") !== null
    ) {
      return new Response(null, {
        headers: new Headers({
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST",
          "Access-Control-Allow-Headers": "Content-Type, Digest, Authorization",
          "Access-Control-Max-Age": "86400",
        }),
      });
    } else {
      return new Response();
    }
  }),
});

/**
 * Logs why a chat request failed. The error object itself is not logged,
 * because it holds the full request, including the user's notes.
 */
function logChatError(model: string, error: unknown) {
  console.error("Chat failed", {
    model,
    status: APICallError.isInstance(error) ? error.statusCode : undefined,
    reason: error instanceof Error ? error.message : JSON.stringify(error),
  });
}

/** Reports a reply without any text as an error instead of a blank message. */
function failOnEmptyReply(model: string) {
  let hasText = false;
  let hasError = false;

  return new TransformStream<UIMessageChunk, UIMessageChunk>({
    transform(chunk, controller) {
      if (chunk.type === "text-delta" && chunk.delta.trim()) hasText = true;
      if (chunk.type === "error") hasError = true;
      if (chunk.type === "finish" && !hasText && !hasError) {
        console.error("Chat failed", { model, reason: "Empty reply" });
        controller.enqueue({ type: "error", errorText: "Empty reply" });
      }
      controller.enqueue(chunk);
    },
  });
}

export default http;
