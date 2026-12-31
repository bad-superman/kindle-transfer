import { Hono } from "hono";
import { jsonError } from "./http";
import { applySecurityHeaders } from "./security/headers";
import { apiRoutes } from "./routes/api";
import { receiverRoutes } from "./routes/receiver";

const app = new Hono<{ Bindings: Env }>();

app.route("/", receiverRoutes);
app.route("/", apiRoutes);

app.get("/", (c) => c.redirect("/send", 302));

app.get("/send", async (c) => {
  const asset = await c.env.ASSETS.fetch(new URL("/send/index.html", c.req.url));
  return applySecurityHeaders(asset, "sender", "/send");
});

app.get("/send/", (c) => c.redirect("/send", 302));

app.notFound(async (c) => {
  const asset = await c.env.ASSETS.fetch(c.req.raw);
  if (asset.status !== 404) {
    const path = new URL(c.req.url).pathname;
    const kind = path.startsWith("/receiver") ? "receiver" : "sender";
    return applySecurityHeaders(asset, kind, path);
  }
  return new Response("Not found", { status: 404 });
});

app.onError((error, c) => {
  console.error(JSON.stringify({ message: "unhandled error", path: new URL(c.req.url).pathname }));
  if (new URL(c.req.url).pathname.startsWith("/receiver")) {
    return new Response("Something went wrong.", { status: 500 });
  }
  return jsonError("Internal server error", 500, "internal");
});

const wrapped = new Hono<{ Bindings: Env }>();
wrapped.all("*", async (c) => {
  const response = await app.fetch(c.req.raw, c.env, c.executionCtx);
  const path = new URL(c.req.url).pathname;
  if (path.startsWith("/receiver")) {
    return applySecurityHeaders(response, "receiver", path);
  }
  if (path.startsWith("/api/")) {
    return applySecurityHeaders(response, "api", path);
  }
  if (path === "/send" || path.startsWith("/send/")) {
    return applySecurityHeaders(response, "sender", path);
  }
  return applySecurityHeaders(response, "sender", path);
});

export default wrapped;
