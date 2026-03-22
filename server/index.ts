import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { checkConnection } from "./db.js";
import { requireAuth, type AuthEnv } from "./auth.js";
import { auth } from "./routes/auth.js";
import { library } from "./routes/library.js";
import { proxy } from "./routes/proxy.js";

const app = new Hono<AuthEnv>();

// Public routes
app.route("/api/auth", auth);

// Protected routes
app.use("/api/*", requireAuth);
app.route("/api/library", library);
app.route("/api", proxy);

const port = parseInt(process.env.CHORDS_PORT || "3001", 10);

await checkConnection();

serve({ fetch: app.fetch, port }, () => {
	console.log(`API server running on port ${port}`);
});
