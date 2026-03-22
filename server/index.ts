import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { checkConnection } from "./db.js";
import { library } from "./routes/library.js";
import { proxy } from "./routes/proxy.js";

const app = new Hono();

app.route("/api/library", library);
app.route("/api", proxy);

const port = parseInt(process.env.CHORDS_PORT || "3001", 10);

await checkConnection();

serve({ fetch: app.fetch, port }, () => {
	console.log(`API server running on port ${port}`);
});
