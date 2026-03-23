import { Hono } from "hono";
import sql from "../db.js";
import type { AuthEnv } from "../auth.js";

const library = new Hono<AuthEnv>();

interface SongRow {
	id: string;
	source: string | null;
	source_id: string | null;
	title: string;
	artist: string;
	artist_slug: string;
	title_slug: string;
	chords: string;
	artwork_url: string | null;
	speed: number;
	session_count: number;
	is_favourite: boolean;
	created_at: string;
	favourited_at: string | null;
	last_played_at: string | null;
	last_session_at: string | null;
	deleted_at: string | null;
}

function toJson(row: SongRow) {
	return {
		id: row.id,
		source: row.source,
		sourceId: row.source_id,
		title: row.title,
		artist: row.artist,
		artistSlug: row.artist_slug,
		titleSlug: row.title_slug,
		chords: row.chords,
		artworkUrl: row.artwork_url,
		speed: row.speed,
		sessionCount: row.session_count,
		isFavourite: row.is_favourite,
		createdAt: row.created_at,
		favouritedAt: row.favourited_at,
		lastPlayedAt: row.last_played_at,
		lastSessionAt: row.last_session_at,
		deletedAt: row.deleted_at,
	};
}

function parsePagination(query: Record<string, string>) {
	const page = Math.max(1, parseInt(query.page || "1", 10) || 1);
	const limit = Math.min(50, Math.max(1, parseInt(query.limit || "20", 10) || 20));
	const offset = (page - 1) * limit;
	return { page, limit, offset };
}

function slugify(text: string): string {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.replace(/-{2,}/g, "-");
}

async function generateUniqueSlugs(
	userId: string,
	artist: string,
	title: string,
): Promise<{ artistSlug: string; titleSlug: string }> {
	const artistSlug = slugify(artist);
	const baseSlug = slugify(title);

	let titleSlug = baseSlug;
	let suffix = 0;

	while (true) {
		const existing = await sql`
      SELECT 1 FROM songs
      WHERE user_id = ${userId}
        AND artist_slug = ${artistSlug}
        AND title_slug = ${titleSlug}
        AND deleted_at IS NULL
      LIMIT 1
    `;
		if (existing.length === 0) break;
		suffix++;
		titleSlug = `${baseSlug}-${suffix}`;
	}

	return { artistSlug, titleSlug };
}

// GET /chords
library.get("/chords", async (c) => {
	const userId = c.get("userId");
	const query = c.req.query();
	const { page, limit, offset } = parsePagination(query);
	const favouritesOnly = query.favourites_only === "true";
	const sort = query.sort || "last_played";
	const order = query.order === "asc" ? "asc" : "desc";

	const sortColumn =
		sort === "artist"
			? sql`artist`
			: sort === "song_name"
				? sql`title`
				: sql`last_played_at`;

	const orderClause =
		order === "asc"
			? sql`${sortColumn} ASC NULLS LAST`
			: sql`${sortColumn} DESC NULLS LAST`;

	const whereClause = favouritesOnly
		? sql`WHERE user_id = ${userId} AND is_favourite = TRUE AND deleted_at IS NULL`
		: sql`WHERE user_id = ${userId} AND last_played_at IS NOT NULL AND deleted_at IS NULL`;

	const [rows, countResult] = await Promise.all([
		sql<SongRow[]>`
      SELECT * FROM songs
      ${whereClause}
      ORDER BY ${orderClause}
      LIMIT ${limit} OFFSET ${offset}
    `,
		sql<[{ count: string }]>`
      SELECT COUNT(*) AS count FROM songs
      ${whereClause}
    `,
	]);

	return c.json({
		songs: rows.map(toJson),
		total: parseInt(countResult[0].count, 10),
		page,
		limit,
	});
});

// GET /songs/by-slug/:artistSlug/:titleSlug
library.get("/songs/by-slug/:artistSlug/:titleSlug", async (c) => {
	const userId = c.get("userId");
	const { artistSlug, titleSlug } = c.req.param();

	const rows = await sql<SongRow[]>`
    SELECT * FROM songs
    WHERE user_id = ${userId}
      AND artist_slug = ${artistSlug}
      AND title_slug = ${titleSlug}
      AND deleted_at IS NULL
    LIMIT 1
  `;

	if (rows.length === 0) {
		return c.json({ error: "Song not found" }, 404);
	}

	return c.json({ song: toJson(rows[0]) });
});

// POST /songs/play
library.post("/songs/play", async (c) => {
	const userId = c.get("userId");
	const body = await c.req.json();
	const { source, sourceId, title, artist, chords, artworkUrl } = body;

	if (!title || !artist) {
		return c.json({ error: "title and artist are required" }, 400);
	}

	if (source && sourceId) {
		const existing = await sql<SongRow[]>`
      SELECT * FROM songs
      WHERE user_id = ${userId}
        AND source = ${source}
        AND source_id = ${sourceId}
        AND deleted_at IS NULL
      LIMIT 1
    `;

		if (existing.length > 0) {
			const rows = await sql<SongRow[]>`
        UPDATE songs SET
          title = ${title},
          artist = ${artist},
          chords = ${chords || ""},
          artwork_url = COALESCE(${artworkUrl || null}, artwork_url),
          last_played_at = NOW()
        WHERE id = ${existing[0].id} AND user_id = ${userId}
        RETURNING *
      `;
			return c.json({ song: toJson(rows[0]) });
		}
	}

	const { artistSlug, titleSlug } = await generateUniqueSlugs(userId, artist, title);

	const rows = await sql<SongRow[]>`
    INSERT INTO songs (user_id, source, source_id, title, artist, artist_slug, title_slug, chords, artwork_url, last_played_at)
    VALUES (${userId}, ${source || null}, ${sourceId || null}, ${title}, ${artist}, ${artistSlug}, ${titleSlug}, ${chords || ""}, ${artworkUrl || null}, NOW())
    RETURNING *
  `;

	return c.json({ song: toJson(rows[0]) });
});

// POST /songs/:id/session
library.post("/songs/:id/session", async (c) => {
	const userId = c.get("userId");
	const { id } = c.req.param();

	const rows = await sql<SongRow[]>`
    UPDATE songs SET
      last_played_at = NOW(),
      session_count = CASE
        WHEN last_session_at IS NULL OR last_session_at::date < CURRENT_DATE
        THEN session_count + 1
        ELSE session_count
      END,
      last_session_at = CASE
        WHEN last_session_at IS NULL OR last_session_at::date < CURRENT_DATE
        THEN NOW()
        ELSE last_session_at
      END
    WHERE id = ${id} AND user_id = ${userId} AND deleted_at IS NULL
    RETURNING *
  `;

	if (rows.length === 0) {
		return c.json({ error: "Song not found" }, 404);
	}

	return c.json({ song: toJson(rows[0]) });
});

// POST /songs/:id/favourite
library.post("/songs/:id/favourite", async (c) => {
	const userId = c.get("userId");
	const { id } = c.req.param();

	const rows = await sql<SongRow[]>`
    UPDATE songs SET
      is_favourite = NOT is_favourite,
      favourited_at = CASE WHEN is_favourite THEN NULL ELSE NOW() END
    WHERE id = ${id} AND user_id = ${userId} AND deleted_at IS NULL
    RETURNING *
  `;

	if (rows.length === 0) {
		return c.json({ error: "Song not found" }, 404);
	}

	return c.json({ song: toJson(rows[0]) });
});

// PUT /songs/:id
library.put("/songs/:id", async (c) => {
	const userId = c.get("userId");
	const { id } = c.req.param();
	const body = await c.req.json();

	const newSpeed: number | null =
		typeof body.speed === "number" ? body.speed : null;
	const newChords: string | null =
		typeof body.chords === "string" ? body.chords : null;

	if (newSpeed === null && newChords === null) {
		return c.json({ error: "No valid fields to update" }, 400);
	}

	const setClauses = [];
	if (newSpeed !== null) setClauses.push(sql`speed = ${newSpeed}`);
	if (newChords !== null) setClauses.push(sql`chords = ${newChords}`);

	const setFragment = setClauses.reduce((a, b) => sql`${a}, ${b}`);

	const rows = await sql<SongRow[]>`
    UPDATE songs SET
      ${setFragment}
    WHERE id = ${id} AND user_id = ${userId} AND deleted_at IS NULL
    RETURNING *
  `;

	if (rows.length === 0) {
		return c.json({ error: "Song not found" }, 404);
	}

	return c.json({ song: toJson(rows[0]) });
});

// DELETE /songs/:id (soft delete)
library.delete("/songs/:id", async (c) => {
	const userId = c.get("userId");
	const { id } = c.req.param();

	const rows = await sql<SongRow[]>`
    UPDATE songs SET deleted_at = NOW()
    WHERE id = ${id} AND user_id = ${userId} AND deleted_at IS NULL
    RETURNING *
  `;

	if (rows.length === 0) {
		return c.json({ error: "Song not found" }, 404);
	}

	return c.json({ ok: true });
});

// GET /searches
library.get("/searches", async (c) => {
	const userId = c.get("userId");
	const query = c.req.query();
	const { page, limit, offset } = parsePagination(query);

	const [rows, countResult] = await Promise.all([
		sql<{ id: string; query: string; searched_at: string }[]>`
      SELECT * FROM searches
      WHERE user_id = ${userId}
      ORDER BY searched_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `,
		sql<[{ count: string }]>`
      SELECT COUNT(*) AS count FROM searches
      WHERE user_id = ${userId}
    `,
	]);

	return c.json({
		searches: rows.map((r) => ({
			id: r.id,
			query: r.query,
			searchedAt: r.searched_at,
		})),
		total: parseInt(countResult[0].count, 10),
		page,
		limit,
	});
});

// POST /searches
library.post("/searches", async (c) => {
	const userId = c.get("userId");
	const body = await c.req.json();
	const { query } = body;

	if (!query || !query.trim()) {
		return c.json({ error: "query is required" }, 400);
	}

	const rows = await sql<{ id: string; query: string; searched_at: string }[]>`
    INSERT INTO searches (user_id, query) VALUES (${userId}, ${query.trim()})
    ON CONFLICT (user_id, query) DO UPDATE SET searched_at = NOW()
    RETURNING *
  `;

	return c.json({
		search: {
			id: rows[0].id,
			query: rows[0].query,
			searchedAt: rows[0].searched_at,
		},
	});
});

// DELETE /searches/:id
library.delete("/searches/:id", async (c) => {
	const userId = c.get("userId");
	const { id } = c.req.param();
	await sql`DELETE FROM searches WHERE id = ${id} AND user_id = ${userId}`;
	return c.json({ ok: true });
});

export { library };
