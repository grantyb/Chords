CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS songs (
	id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
	source         TEXT,
	source_id      TEXT,
	title          TEXT NOT NULL,
	artist         TEXT NOT NULL,
	artist_slug    TEXT,
	title_slug     TEXT,
	chords         TEXT NOT NULL DEFAULT '',
	artwork_url    TEXT,
	speed          REAL NOT NULL DEFAULT 1.0,
	session_count  INTEGER NOT NULL DEFAULT 0,
	is_favourite   BOOLEAN NOT NULL DEFAULT FALSE,
	created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	favourited_at  TIMESTAMPTZ,
	last_played_at TIMESTAMPTZ,
	last_session_at TIMESTAMPTZ,
	deleted_at     TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS searches (
	id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
	query      TEXT NOT NULL,
	searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_searches_query_unique ON searches (query);
CREATE INDEX IF NOT EXISTS idx_searches_searched_at ON searches (searched_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_songs_slug_unique ON songs (artist_slug, title_slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_songs_source_unique ON songs (source, source_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_songs_last_played ON songs (last_played_at DESC NULLS LAST) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_songs_favourite ON songs (is_favourite, favourited_at DESC NULLS LAST) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_songs_artist ON songs (artist);
CREATE INDEX IF NOT EXISTS idx_songs_title ON songs (title);
