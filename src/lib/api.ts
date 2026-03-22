import type { LibrarySong, SearchEntry } from "../types";

interface PaginatedResponse {
	songs: LibrarySong[];
	total: number;
	page: number;
	limit: number;
}

export async function fetchRecent(
	page = 1,
	limit = 20,
	favouritesFirst = false,
): Promise<PaginatedResponse> {
	const params = new URLSearchParams({
		page: String(page),
		limit: String(limit),
	});
	if (favouritesFirst) params.set("favourites_first", "true");
	const res = await fetch(`/api/library/recent?${params}`);
	if (!res.ok) throw new Error("Failed to fetch recent songs");
	return res.json();
}

export async function fetchFavourites(
	page = 1,
	limit = 20,
	sort: "artist" | "date_added" | "song_name" = "date_added",
	order: "asc" | "desc" = "desc",
): Promise<PaginatedResponse> {
	const params = new URLSearchParams({
		page: String(page),
		limit: String(limit),
		sort,
		order,
	});
	const res = await fetch(`/api/library/favourites?${params}`);
	if (!res.ok) throw new Error("Failed to fetch favourites");
	return res.json();
}

export async function recordPlay(data: {
	source: string;
	sourceId: string;
	title: string;
	artist: string;
	chords: string;
	artworkUrl?: string | null;
}): Promise<LibrarySong> {
	const res = await fetch("/api/library/songs/play", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(data),
	});
	if (!res.ok) throw new Error("Failed to record play");
	const json = await res.json();
	return json.song;
}

export async function recordSession(id: string): Promise<LibrarySong> {
	const res = await fetch(`/api/library/songs/${id}/session`, {
		method: "POST",
	});
	if (!res.ok) throw new Error("Failed to record session");
	const json = await res.json();
	return json.song;
}

export async function toggleFavourite(id: string): Promise<LibrarySong> {
	const res = await fetch(`/api/library/songs/${id}/favourite`, {
		method: "POST",
	});
	if (!res.ok) throw new Error("Failed to toggle favourite");
	const json = await res.json();
	return json.song;
}

export async function updateSongPrefs(
	id: string,
	prefs: { speed?: number },
): Promise<LibrarySong> {
	const res = await fetch(`/api/library/songs/${id}`, {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(prefs),
	});
	if (!res.ok) throw new Error("Failed to update song preferences");
	const json = await res.json();
	return json.song;
}

interface PaginatedSearchResponse {
	searches: SearchEntry[];
	total: number;
	page: number;
	limit: number;
}

export async function fetchSearches(
	page = 1,
	limit = 20,
): Promise<PaginatedSearchResponse> {
	const params = new URLSearchParams({
		page: String(page),
		limit: String(limit),
	});
	const res = await fetch(`/api/library/searches?${params}`);
	if (!res.ok) throw new Error("Failed to fetch searches");
	return res.json();
}

export async function saveSearch(query: string): Promise<SearchEntry> {
	const res = await fetch("/api/library/searches", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ query }),
	});
	if (!res.ok) throw new Error("Failed to save search");
	const json = await res.json();
	return json.search;
}

export async function deleteSearch(id: string): Promise<void> {
	const res = await fetch(`/api/library/searches/${id}`, {
		method: "DELETE",
	});
	if (!res.ok) throw new Error("Failed to delete search");
}

export async function fetchSongBySlug(
	artistSlug: string,
	titleSlug: string,
): Promise<LibrarySong> {
	const res = await fetch(
		`/api/library/songs/by-slug/${encodeURIComponent(artistSlug)}/${encodeURIComponent(titleSlug)}`,
	);
	if (!res.ok) throw new Error("Song not found");
	const json = await res.json();
	return json.song;
}

export async function deleteSong(id: string): Promise<void> {
	const res = await fetch(`/api/library/songs/${id}`, {
		method: "DELETE",
	});
	if (!res.ok) throw new Error("Failed to delete song");
}
