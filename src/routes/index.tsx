import { createRoute, useNavigate } from "@tanstack/react-router";
import { useState, useCallback, useEffect } from "react";
import { protectedLayout } from "./_protected";
import { AccountMenu } from "../components/AccountMenu";
import { TabBar } from "../components/TabBar";
import { recordPlay, fetchSearches, saveSearch, deleteSearch } from "../lib/api";
import type { SongResult, SearchEntry } from "../types";

export const indexRoute = createRoute({
	getParentRoute: () => protectedLayout,
	path: "/",
	component: SearchPage,
});

function SearchPage() {
	const navigate = useNavigate();
	const [query, setQuery] = useState("");
	const [results, setResults] = useState<SongResult[]>([]);
	const [recentSearches, setRecentSearches] = useState<SearchEntry[]>([]);
	const [loading, setLoading] = useState(false);
	const [searched, setSearched] = useState(false);

	useEffect(() => {
		fetchSearches(1, 10)
			.then((data) => setRecentSearches(data.searches))
			.catch(() => {});
	}, []);

	const selectSong = useCallback(
		async (song: SongResult) => {
			try {
				// Fetch chord data from Songsterr
				const sourceId = String(song.songId);
				const chordsRes = await fetch(`/api/songsterr/api/chords/${sourceId}`);
				let chords = "";
				let artworkUrl: string | null = null;
				if (chordsRes.ok) {
					const chordsData = await chordsRes.json();
					if (chordsData.chordpro) {
						const cpRes = await fetch(
							`/api/chordpro/${sourceId}/${chordsData.chordsRevisionId}/${chordsData.chordpro}.chordpro`,
						);
						if (cpRes.ok) chords = await cpRes.text();
					}
				}

				// Fetch artwork from iTunes
				try {
					const query = encodeURIComponent(`${song.artist} ${song.title}`);
					const itunesRes = await fetch(`/api/itunes/search?term=${query}&entity=song&limit=1`);
					if (itunesRes.ok) {
						const itunesData = await itunesRes.json();
						if (itunesData.results?.[0]?.artworkUrl100) {
							artworkUrl = itunesData.results[0].artworkUrl100.replace("100x100", "600x600");
						}
					}
				} catch {
					// Artwork is non-critical
				}

				const libSong = await recordPlay({
					source: "songsterr",
					sourceId,
					title: song.title,
					artist: song.artist,
					chords,
					artworkUrl,
				});
				navigate({
					to: "/play/$artistSlug/$titleSlug",
					params: {
						artistSlug: libSong.artistSlug,
						titleSlug: libSong.titleSlug,
					},
				});
			} catch {
				// Fallback: still try to navigate if record fails
			}
		},
		[navigate],
	);

	const doSearch = useCallback(async (q: string) => {
		const trimmed = q.trim();
		if (!trimmed) return;
		setQuery(trimmed);
		setLoading(true);
		setSearched(true);
		try {
			const res = await fetch(`/api/songsterr/api/songs?pattern=${encodeURIComponent(trimmed)}`);
			if (!res.ok) throw new Error("Search failed");
			const data = await res.json();
			setResults(data);
			saveSearch(trimmed)
				.then((entry) => setRecentSearches((prev) => [entry, ...prev.slice(0, 9)]))
				.catch(() => {});
		} catch {
			setResults([]);
		} finally {
			setLoading(false);
		}
	}, []);

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		doSearch(query);
	};

	const handleDeleteSearch = (entry: SearchEntry, e: React.MouseEvent) => {
		e.stopPropagation();
		deleteSearch(entry.id).catch(() => {});
		setRecentSearches((prev) => prev.filter((s) => s.id !== entry.id));
	};

	return (
		<div className="home-page">
			<header className="search-header">
				<AccountMenu />
				<h1>Chords</h1>
				<p className="tagline">Find chords. Play along.</p>
			</header>

			<TabBar />

			<div className="tab-content">
				<form onSubmit={handleSubmit} className="search-form">
					<input type="search" className="search-input" placeholder="Search songs, artists..." value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
					<button type="submit" className="search-button" disabled={loading}>
						{loading ? "..." : "Search"}
					</button>
				</form>

				{!searched && recentSearches.length > 0 && (
					<div className="recent-searches">
						<h3 className="recent-searches-title">Recent Searches</h3>
						<ul className="recent-searches-list">
							{recentSearches.map((entry) => (
								<li key={entry.id} className="recent-search-item">
									<button className="recent-search-btn" onClick={() => doSearch(entry.query)}>
										{entry.query}
									</button>
									<button className="recent-search-delete" onClick={(e) => handleDeleteSearch(entry, e)}>
										&times;
									</button>
								</li>
							))}
						</ul>
					</div>
				)}

				{searched && !loading && results.length === 0 && <p className="no-results">No results found. Try a different search.</p>}

				{results.length > 0 && (
					<ul className="results-list">
						{results.map((song) => (
							<li key={`${song.songId}-${song.revisionId}`} className="result-item">
								<button className="result-button" onClick={() => selectSong(song)}>
									<span className="song-title">{song.title}</span>
									<span className="song-artist">{song.artist}</span>
									{song.chordsPresent && <span className="has-chords">chords</span>}
								</button>
							</li>
						))}
					</ul>
				)}
			</div>
		</div>
	);
}
