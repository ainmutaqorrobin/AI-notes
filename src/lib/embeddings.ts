import { openai } from "@ai-sdk/openai";
import { embed, embedMany } from "ai";

interface EmbeddingObject {
  content: string;
  embedding: number[];
}

const embeddingModel = openai.embedding("text-embedding-3-small");

/** Keeps a chunk within the embedding model's input limit of 8,192 tokens. */
const MAX_CHUNK_LENGTH = 4000;
/** Keeps the result small enough to store in one Convex mutation. */
const MAX_CHUNKS = 200;

export function generateChunks(input: string) {
  const chunks = input
    .split("\n\n")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .flatMap(splitLongChunk);

  return chunks.length > MAX_CHUNKS ? joinShortChunks(chunks) : chunks;
}

function splitLongChunk(chunk: string) {
  const parts = [];
  for (let start = 0; start < chunk.length; start += MAX_CHUNK_LENGTH) {
    parts.push(chunk.slice(start, start + MAX_CHUNK_LENGTH));
  }
  return parts;
}

function joinShortChunks(chunks: string[]) {
  const joined: string[] = [];
  for (const chunk of chunks) {
    const last = joined[joined.length - 1];
    if (last && last.length + chunk.length + 2 <= MAX_CHUNK_LENGTH) {
      joined[joined.length - 1] = `${last}\n\n${chunk}`;
    } else {
      joined.push(chunk);
    }
  }
  return joined;
}

export async function generateEmbeddings(
  value: string
): Promise<Array<EmbeddingObject>> {
  const chunks = generateChunks(value);
  if (chunks.length === 0) return [];

  const { embeddings } = await embedMany({
    model: embeddingModel,
    values: chunks,
  });

  return embeddings.map((embedding, index) => ({
    content: chunks[index],
    embedding,
  }));
}

export async function generateEmbedding(value: string): Promise<number[]> {
  const { embedding } = await embed({
    model: embeddingModel,
    value,
  });

  return embedding;
}
