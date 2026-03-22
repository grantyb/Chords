import { Hono } from "hono";
import { setCookie, deleteCookie } from "hono/cookie";
import sql from "../db.js";
import { hashPassword, verifyPassword, signToken, requireAuth, type AuthEnv } from "../auth.js";

const auth = new Hono<AuthEnv>();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function setTokenCookie(c: Parameters<typeof setCookie>[0], token: string) {
	setCookie(c, "token", token, {
		httpOnly: true,
		path: "/",
		sameSite: "Lax",
		maxAge: 60 * 60 * 24 * 30,
	});
}

// POST /signup
auth.post("/signup", async (c) => {
	const body = await c.req.json();
	const { email, password } = body;

	if (!email || !EMAIL_RE.test(email)) {
		return c.json({ error: "A valid email address is required" }, 400);
	}
	if (!password || password.length < 8) {
		return c.json({ error: "Password must be at least 8 characters" }, 400);
	}

	const existing = await sql`SELECT 1 FROM users WHERE LOWER(email) = LOWER(${email}) LIMIT 1`;
	if (existing.length > 0) {
		return c.json({ error: "An account with this email already exists" }, 409);
	}

	const hashed = await hashPassword(password);
	const rows = await sql<{ id: string; email: string }[]>`
		INSERT INTO users (email, password) VALUES (${email.trim()}, ${hashed})
		RETURNING id, email
	`;

	const user = rows[0];
	const token = await signToken(user.id);
	setTokenCookie(c, token);
	return c.json({ user: { id: user.id, email: user.email } });
});

// POST /signin
auth.post("/signin", async (c) => {
	const body = await c.req.json();
	const { email, password } = body;

	if (!email || !password) {
		return c.json({ error: "Email and password are required" }, 400);
	}

	const rows = await sql<{ id: string; email: string; password: string }[]>`
		SELECT id, email, password FROM users WHERE LOWER(email) = LOWER(${email}) LIMIT 1
	`;
	if (rows.length === 0) {
		return c.json({ error: "Invalid email or password" }, 401);
	}

	const user = rows[0];
	const valid = await verifyPassword(password, user.password);
	if (!valid) {
		return c.json({ error: "Invalid email or password" }, 401);
	}

	const token = await signToken(user.id);
	setTokenCookie(c, token);
	return c.json({ user: { id: user.id, email: user.email } });
});

// POST /signout
auth.post("/signout", async (c) => {
	deleteCookie(c, "token", { path: "/" });
	return c.json({ ok: true });
});

// GET /me
auth.get("/me", requireAuth, async (c) => {
	const userId = c.get("userId");
	const rows = await sql<{ id: string; email: string }[]>`
		SELECT id, email FROM users WHERE id = ${userId} LIMIT 1
	`;
	if (rows.length === 0) {
		return c.json({ error: "User not found" }, 404);
	}
	return c.json({ user: { id: rows[0].id, email: rows[0].email } });
});

// PUT /me
auth.put("/me", requireAuth, async (c) => {
	const userId = c.get("userId");
	const body = await c.req.json();

	if (body.email !== undefined) {
		const email = body.email?.trim();
		if (!email || !EMAIL_RE.test(email)) {
			return c.json({ error: "A valid email address is required" }, 400);
		}
		const existing = await sql`
			SELECT 1 FROM users WHERE LOWER(email) = LOWER(${email}) AND id != ${userId} LIMIT 1
		`;
		if (existing.length > 0) {
			return c.json({ error: "An account with this email already exists" }, 409);
		}
		await sql`UPDATE users SET email = ${email} WHERE id = ${userId}`;
	}

	if (body.newPassword !== undefined) {
		if (!body.currentPassword) {
			return c.json({ error: "Current password is required" }, 400);
		}
		if (!body.newPassword || body.newPassword.length < 8) {
			return c.json({ error: "New password must be at least 8 characters" }, 400);
		}

		const rows = await sql<{ password: string }[]>`
			SELECT password FROM users WHERE id = ${userId} LIMIT 1
		`;
		const valid = await verifyPassword(body.currentPassword, rows[0].password);
		if (!valid) {
			return c.json({ error: "Current password is incorrect" }, 401);
		}

		const hashed = await hashPassword(body.newPassword);
		await sql`UPDATE users SET password = ${hashed} WHERE id = ${userId}`;
	}

	const rows = await sql<{ id: string; email: string }[]>`
		SELECT id, email FROM users WHERE id = ${userId} LIMIT 1
	`;
	return c.json({ user: { id: rows[0].id, email: rows[0].email } });
});

export { auth };
