import { createRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useCallback, useEffect, useReducer } from "react";
import { protectedLayout } from "./_protected";
import { TabBar } from "../components/TabBar";
import { HeartIcon } from "../components/HeartIcon";
import { fetchRecent, toggleFavourite } from "../lib/api";
import type { LibrarySong } from "../types";

type SortOption = "last_played:desc" | "last_played:asc" | "artist:asc" | "song_name:asc";

const validSortOptions: SortOption[] = ["last_played:desc", "last_played:asc", "artist:asc", "song_name:asc"];

interface ChordsSearch {
	sort?: SortOption;
	fav?: boolean;
}

export const chordsRoute = createRoute({
	getParentRoute: () => protectedLayout,
	path: "/chords",
	component: ChordsPage,
	validateSearch: (search: Record<string, unknown>): ChordsSearch => ({
		sort: validSortOptions.includes(search.sort as SortOption) ? (search.sort as SortOption) : undefined,
		fav: search.fav === true || search.fav === "true" ? true : undefined,
	}),
});

function formatTimeAgo(date: Date): string {
	const diffMs = Date.now() - date.getTime();
	const diffMins = Math.floor(diffMs / 60000);
	if (diffMins < 1) return "just now";
	if (diffMins < 60) return `${diffMins}m ago`;
	const diffHours = Math.floor(diffMins / 60);
	if (diffHours < 24) return `${diffHours}h ago`;
	const diffDays = Math.floor(diffHours / 24);
	if (diffDays < 7) return `${diffDays}d ago`;
	return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function TimeAgo({ dateStr }: { dateStr: string }) {
	const [, tick] = useReducer((n: number) => n + 1, 0);

	useEffect(() => {
		const id = setInterval(tick, 60000);
		return () => clearInterval(id);
	}, []);

	return <>{formatTimeAgo(new Date(dateStr))}</>;
}

function parseSortOption(option: SortOption): { sort: "last_played" | "artist" | "song_name"; order: "asc" | "desc" } {
	const [sort, order] = option.split(":") as ["last_played" | "artist" | "song_name", "asc" | "desc"];
	return { sort, order };
}

function ChordsPage() {
	const navigate = useNavigate({ from: "/chords" });
	const { sort: sortOption = "last_played:desc", fav: favouritesOnly = false } = chordsRoute.useSearch();
	const { sort, order } = parseSortOption(sortOption);

	const [songs, setSongs] = useState<LibrarySong[]>([]);
	const [total, setTotal] = useState(0);
	const [page, setPage] = useState(1);
	const [loading, setLoading] = useState(true);

	const load = useCallback(
		async (p: number, append = false) => {
			setLoading(true);
			try {
				const data = await fetchRecent(p, 20, { favouritesOnly, sort, order });
				setSongs((prev) => (append ? [...prev, ...data.songs] : data.songs));
				setTotal(data.total);
				setPage(p);
			} catch {
				if (!append) setSongs([]);
			} finally {
				setLoading(false);
			}
		},
		[favouritesOnly, sort, order],
	);

	useEffect(() => {
		load(1);
	}, [load]);

	const handleToggleFavourite = async (song: LibrarySong, e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			const updated = await toggleFavourite(song.id);
			setSongs((prev) => prev.map((s) => (s.id === song.id ? updated : s)));
		} catch {
			// ignore
		}
	};

	const hasMore = songs.length < total;

	return (
		<div className="home-page">
			<header className="search-header">
				<Link to="." search={{ account: true }} className="avatar-btn">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<circle cx="12" cy="8" r="4" />
						<path d="M20 21a8 8 0 0 0-16 0" />
					</svg>
				</Link>
				<h1>Chords</h1>
				<p className="tagline">Find chords. Play along.</p>
			</header>

			<TabBar />

			<div className="tab-content">
				<div className="library-tab">
					<div className="library-controls">
						<select
							className="library-select"
							value={sortOption}
							onChange={(e) =>
								navigate({
									search: (prev: Record<string, unknown>) => ({ ...prev, sort: e.target.value as SortOption }),
									replace: true,
								})
							}
						>
							<option value="last_played:desc">Last played (newest first)</option>
							<option value="last_played:asc">Last played (oldest first)</option>
							<option value="artist:asc">Artist</option>
							<option value="song_name:asc">Song name</option>
						</select>
						<button
							className={`fav-btn ${favouritesOnly ? "is-fav" : ""}`}
							onClick={() =>
								navigate({
									search: (prev: Record<string, unknown>) => ({ ...prev, fav: !favouritesOnly || undefined }),
									replace: true,
								})
							}
						>
							<HeartIcon />
						</button>
					</div>

					{!loading && songs.length === 0 && <p className="no-results">No songs yet. Search and play a song to get started.</p>}

					<ul className="results-list">
						{songs.map((song) => (
							<li
								key={song.id}
								className="result-item result-button library-item"
								onClick={() =>
									navigate({
										to: "/play/$artistSlug/$titleSlug",
										params: {
											artistSlug: song.artistSlug,
											titleSlug: song.titleSlug,
										},
									})
								}
							>
								{song.artworkUrl && <img className="library-thumb" src={song.artworkUrl} alt="" />}
								<div className="library-item-info">
									<span className="song-title">{song.title}</span>
									<span className="song-artist">{song.artist}</span>
								</div>
								<div className="library-item-meta">
									{song.lastPlayedAt && <span className="last-played"><TimeAgo dateStr={song.lastPlayedAt} /></span>}
									<button className={`fav-btn small ${song.isFavourite ? "is-fav" : ""}`} onClick={(e) => handleToggleFavourite(song, e)}>
										<HeartIcon />
									</button>
									<span className="play-count">{song.sessionCount}x</span>
								</div>
							</li>
						))}
					</ul>

					{loading && <p className="loading-inline">Loading...</p>}
					{hasMore && !loading && (
						<button className="load-more-btn" onClick={() => load(page + 1, true)}>
							Load more
						</button>
					)}
				</div>
			</div>
		</div>
	);
}
