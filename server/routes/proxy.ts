import { Hono } from "hono";

const proxy = new Hono();

proxy.all("/songsterr/*", async (c) => {
	const path = c.req.path.replace(/^\/api\/songsterr/, "");
	const query = new URL(c.req.url).search;
	const url = `https://www.songsterr.com${path}${query}`;
	const res = await fetch(url, {
		method: c.req.method,
		headers: { "User-Agent": "Chords/1.0" },
	});
	return new Response(res.body, {
		status: res.status,
		headers: { "Content-Type": res.headers.get("Content-Type") || "application/octet-stream" },
	});
});

proxy.all("/chordpro/*", async (c) => {
	const path = c.req.path.replace(/^\/api\/chordpro/, "");
	const query = new URL(c.req.url).search;
	const url = `https://chordpro2.songsterr.com${path}${query}`;
	const res = await fetch(url, {
		method: c.req.method,
		headers: { "User-Agent": "Chords/1.0" },
	});
	return new Response(res.body, {
		status: res.status,
		headers: { "Content-Type": res.headers.get("Content-Type") || "application/octet-stream" },
	});
});

proxy.all("/itunes/*", async (c) => {
	const path = c.req.path.replace(/^\/api\/itunes/, "");
	const query = new URL(c.req.url).search;
	const url = `https://itunes.apple.com${path}${query}`;
	const res = await fetch(url, {
		method: c.req.method,
		headers: { "User-Agent": "Chords/1.0" },
	});
	return new Response(res.body, {
		status: res.status,
		headers: { "Content-Type": res.headers.get("Content-Type") || "application/octet-stream" },
	});
});

export { proxy };
