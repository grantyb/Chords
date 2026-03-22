import { Hono } from "hono";
import sql from "../db.js";

const library = new Hono();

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
	artist: string,
	title: string,
): Promise<{ artistSlug: string; titleSlug: string }> {
	const artistSlug = slugify(artist);
	const baseSlug = slugify(title);

	// Try base slug first
	let titleSlug = baseSlug;
	let suffix = 0;

	while (true) {
		const existing = await sql`
      SELECT 1 FROM songs
      WHERE artist_slug = ${artistSlug}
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

// GET /recent
library.get("/recent", async (c) => {
	const query = c.req.query();
	const { page, limit, offset } = parsePagination(query);
	const favouritesFirst = query.favourites_first === "true";

	const orderClause = favouritesFirst
		? sql`is_favourite DESC, last_played_at DESC NULLS LAST`
		: sql`last_played_at DESC NULLS LAST`;

	const [rows, countResult] = await Promise.all([
		sql<SongRow[]>`
      SELECT * FROM songs
      WHERE last_played_at IS NOT NULL AND deleted_at IS NULL
      ORDER BY ${orderClause}
      LIMIT ${limit} OFFSET ${offset}
    `,
		sql<[{ count: string }]>`
      SELECT COUNT(*) AS count FROM songs
      WHERE last_played_at IS NOT NULL AND deleted_at IS NULL
    `,
	]);

	return c.json({
		songs: rows.map(toJson),
		total: parseInt(countResult[0].count, 10),
		page,
		limit,
	});
});

// GET /favourites
library.get("/favourites", async (c) => {
	const query = c.req.query();
	const { page, limit, offset } = parsePagination(query);
	const sort = query.sort || "date_added";
	const order = query.order === "asc" ? "asc" : "desc";

	const sortColumn =
		sort === "artist"
			? sql`artist`
			: sort === "song_name"
				? sql`title`
				: sql`favourited_at`;

	const orderClause =
		order === "asc"
			? sql`${sortColumn} ASC NULLS LAST`
			: sql`${sortColumn} DESC NULLS LAST`;

	const [rows, countResult] = await Promise.all([
		sql<SongRow[]>`
      SELECT * FROM songs
      WHERE is_favourite = TRUE AND deleted_at IS NULL
      ORDER BY ${orderClause}
      LIMIT ${limit} OFFSET ${offset}
    `,
		sql<[{ count: string }]>`
      SELECT COUNT(*) AS count FROM songs
      WHERE is_favourite = TRUE AND deleted_at IS NULL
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
	const { artistSlug, titleSlug } = c.req.param();

	const rows = await sql<SongRow[]>`
    SELECT * FROM songs
    WHERE artist_slug = ${artistSlug}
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
	const body = await c.req.json();
	const { source, sourceId, title, artist, chords, artworkUrl } = body;

	if (!title || !artist) {
		return c.json({ error: "title and artist are required" }, 400);
	}

	// Check if this source+sourceId already exists (non-deleted)
	if (source && sourceId) {
		const existing = await sql<SongRow[]>`
      SELECT * FROM songs
      WHERE source = ${source}
        AND source_id = ${sourceId}
        AND deleted_at IS NULL
      LIMIT 1
    `;

		if (existing.length > 0) {
			// Update metadata and last_played_at
			const rows = await sql<SongRow[]>`
        UPDATE songs SET
          title = ${title},
          artist = ${artist},
          chords = ${chords || ""},
          artwork_url = COALESCE(${artworkUrl || null}, artwork_url),
          last_played_at = NOW()
        WHERE id = ${existing[0].id}
        RETURNING *
      `;
			return c.json({ song: toJson(rows[0]) });
		}
	}

	// New song — generate slugs
	const { artistSlug, titleSlug } = await generateUniqueSlugs(artist, title);

	const rows = await sql<SongRow[]>`
    INSERT INTO songs (source, source_id, title, artist, artist_slug, title_slug, chords, artwork_url, last_played_at)
    VALUES (${source || null}, ${sourceId || null}, ${title}, ${artist}, ${artistSlug}, ${titleSlug}, ${chords || ""}, ${artworkUrl || null}, NOW())
    RETURNING *
  `;

	return c.json({ song: toJson(rows[0]) });
});

// POST /songs/:id/session — increment session_count once per day
library.post("/songs/:id/session", async (c) => {
	const { id } = c.req.param();

	const rows = await sql<SongRow[]>`
    UPDATE songs SET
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
    WHERE id = ${id} AND deleted_at IS NULL
    RETURNING *
  `;

	if (rows.length === 0) {
		return c.json({ error: "Song not found" }, 404);
	}

	return c.json({ song: toJson(rows[0]) });
});

// POST /songs/:id/favourite
library.post("/songs/:id/favourite", async (c) => {
	const { id } = c.req.param();

	const rows = await sql<SongRow[]>`
    UPDATE songs SET
      is_favourite = NOT is_favourite,
      favourited_at = CASE WHEN is_favourite THEN NULL ELSE NOW() END
    WHERE id = ${id} AND deleted_at IS NULL
    RETURNING *
  `;

	if (rows.length === 0) {
		return c.json({ error: "Song not found" }, 404);
	}

	return c.json({ song: toJson(rows[0]) });
});

// PUT /songs/:id
library.put("/songs/:id", async (c) => {
	const { id } = c.req.param();
	const body = await c.req.json();

	const newSpeed: number | null =
		typeof body.speed === "number" ? body.speed : null;

	if (newSpeed === null) {
		return c.json({ error: "No valid fields to update" }, 400);
	}

	const rows = await sql<SongRow[]>`
    UPDATE songs SET
      speed = ${newSpeed}
    WHERE id = ${id} AND deleted_at IS NULL
    RETURNING *
  `;

	if (rows.length === 0) {
		return c.json({ error: "Song not found" }, 404);
	}

	return c.json({ song: toJson(rows[0]) });
});

// DELETE /songs/:id (soft delete)
library.delete("/songs/:id", async (c) => {
	const { id } = c.req.param();

	const rows = await sql<SongRow[]>`
    UPDATE songs SET deleted_at = NOW()
    WHERE id = ${id} AND deleted_at IS NULL
    RETURNING *
  `;

	if (rows.length === 0) {
		return c.json({ error: "Song not found" }, 404);
	}

	return c.json({ ok: true });
});

// GET /searches
library.get("/searches", async (c) => {
	const query = c.req.query();
	const { page, limit, offset } = parsePagination(query);

	const [rows, countResult] = await Promise.all([
		sql<{ id: string; query: string; searched_at: string }[]>`
      SELECT * FROM searches
      ORDER BY searched_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `,
		sql<[{ count: string }]>`
      SELECT COUNT(*) AS count FROM searches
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
	const body = await c.req.json();
	const { query } = body;

	if (!query || !query.trim()) {
		return c.json({ error: "query is required" }, 400);
	}

	const rows = await sql<{ id: string; query: string; searched_at: string }[]>`
    INSERT INTO searches (query) VALUES (${query.trim()})
    ON CONFLICT (query) DO UPDATE SET searched_at = NOW()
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
	const { id } = c.req.param();
	await sql`DELETE FROM searches WHERE id = ${id}`;
	return c.json({ ok: true });
});

export { library };
