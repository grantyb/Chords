import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { Context, Next } from "hono";
import { getCookie } from "hono/cookie";

const JWT_SECRET_RAW = process.env.CHORDS_JWT_SECRET || (() => {
	console.warn("CHORDS_JWT_SECRET is not set — using a random secret (sessions will not survive restarts)");
	return randomBytes(32).toString("hex");
})();

const JWT_SECRET = new TextEncoder().encode(JWT_SECRET_RAW);

export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(16);
	return new Promise((resolve, reject) => {
		scrypt(password, salt, 64, (err, derived) => {
			if (err) return reject(err);
			resolve(`${salt.toString("hex")}:${derived.toString("hex")}`);
		});
	});
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
	const [saltHex, hashHex] = stored.split(":");
	const salt = Buffer.from(saltHex, "hex");
	const expected = Buffer.from(hashHex, "hex");
	return new Promise((resolve, reject) => {
		scrypt(password, salt, 64, (err, derived) => {
			if (err) return reject(err);
			resolve(timingSafeEqual(derived, expected));
		});
	});
}

export async function signToken(userId: string): Promise<string> {
	return new SignJWT({ sub: userId })
		.setProtectedHeader({ alg: "HS256" })
		.setExpirationTime("30d")
		.sign(JWT_SECRET);
}

export async function verifyToken(token: string): Promise<string | null> {
	try {
		const { payload } = await jwtVerify(token, JWT_SECRET);
		return (payload.sub as string) ?? null;
	} catch {
		return null;
	}
}

export type AuthEnv = { Variables: { userId: string } };

export async function requireAuth(c: Context<AuthEnv>, next: Next) {
	const token = getCookie(c, "token");
	if (!token) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	const userId = await verifyToken(token);
	if (!userId) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	c.set("userId", userId);
	return next();
}
