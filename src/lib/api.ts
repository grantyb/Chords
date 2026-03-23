import type { AuthUser, LibrarySong, SearchEntry } from "../types";

// Auth

export async function signIn(email: string, password: string): Promise<AuthUser> {
	const res = await fetch("/api/auth/signin", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ email, password }),
	});
	if (!res.ok) {
		const json = await res.json();
		throw new Error(json.error || "Sign in failed");
	}
	const json = await res.json();
	return json.user;
}

export async function signUp(email: string, password: string): Promise<AuthUser> {
	const res = await fetch("/api/auth/signup", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ email, password }),
	});
	if (!res.ok) {
		const json = await res.json();
		throw new Error(json.error || "Sign up failed");
	}
	const json = await res.json();
	return json.user;
}

export async function signOut(): Promise<void> {
	await fetch("/api/auth/signout", { method: "POST" });
}

export async function fetchMe(): Promise<AuthUser> {
	const res = await fetch("/api/auth/me");
	if (!res.ok) throw new Error("Not authenticated");
	const json = await res.json();
	return json.user;
}

export async function updateAccount(data: {
	email?: string;
	currentPassword?: string;
	newPassword?: string;
}): Promise<AuthUser> {
	const res = await fetch("/api/auth/me", {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(data),
	});
	if (!res.ok) {
		const json = await res.json();
		throw new Error(json.error || "Update failed");
	}
	const json = await res.json();
	return json.user;
}

// Library

interface PaginatedResponse {
	songs: LibrarySong[];
	total: number;
	page: number;
	limit: number;
}

export async function fetchRecent(
	page = 1,
	limit = 20,
	options: {
		favouritesOnly?: boolean;
		sort?: "last_played" | "artist" | "song_name";
		order?: "asc" | "desc";
	} = {},
): Promise<PaginatedResponse> {
	const params = new URLSearchParams({
		page: String(page),
		limit: String(limit),
	});
	if (options.favouritesOnly) params.set("favourites_only", "true");
	if (options.sort) params.set("sort", options.sort);
	if (options.order) params.set("order", options.order);
	const res = await fetch(`/api/library/chords?${params}`);
	if (!res.ok) throw new Error("Failed to fetch chords");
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
	prefs: { speed?: number; chords?: string },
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
