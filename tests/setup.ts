/// <reference types="vite/client" />
import { register } from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.*s");

/** An empty backend in memory, with the parts the app installs. */
export function startBackend() {
  const t = convexTest(schema, modules);
  register(t);
  return t;
}
