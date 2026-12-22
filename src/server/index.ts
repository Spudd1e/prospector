import index from "../client/index.html";
import { parseServeClient } from "./app";
import { startServer } from "./start";

const app = startServer({
  client: parseServeClient(Bun.env.SERVE_CLIENT) ? index : undefined,
  apiDocs: Bun.env.NODE_ENV !== "production",
});

console.log(`🚀 Server running at ${app.server!.url}`);

export type App = typeof app;
