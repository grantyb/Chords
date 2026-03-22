export interface AuthUser {
	id: string;
	email: string;
}

export interface SongResult {
	songId: number;
	revisionId: number;
	title: string;
	artist: string;
	chordsPresent?: boolean;
}

export interface ChordProLine {
	type: "line" | "section" | "comment";
	section?: string;
	chunks?: ChordChunk[];
	text?: string;
}

export interface ChordChunk {
	chord?: string;
	lyric: string;
}

export interface ParsedSong {
	title?: string;
	artist?: string;
	lines: ChordProLine[];
}

export interface SearchEntry {
	id: string;
	query: string;
	searchedAt: string;
}

export interface LibrarySong {
	id: string;
	source: string | null;
	sourceId: string | null;
	title: string;
	artist: string;
	artistSlug: string;
	titleSlug: string;
	chords: string;
	artworkUrl: string | null;
	speed: number;
	sessionCount: number;
	isFavourite: boolean;
	createdAt: string;
	favouritedAt: string | null;
	lastPlayedAt: string | null;
	lastSessionAt: string | null;
	deletedAt: string | null;
}
