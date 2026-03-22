import { createRoute, useNavigate } from "@tanstack/react-router";
import { useState, useCallback, useEffect } from "react";
import { rootRoute } from "./__root";
import { TabBar } from "../components/TabBar";
import { fetchFavourites, toggleFavourite } from "../lib/api";
import type { LibrarySong } from "../types";

export const favouritesRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/favourites",
	component: FavouritesPage,
});

type FavSort = "artist" | "date_added" | "song_name";
type SortOrder = "asc" | "desc";

function FavouritesPage() {
	const navigate = useNavigate();
	const [songs, setSongs] = useState<LibrarySong[]>([]);
	const [total, setTotal] = useState(0);
	const [page, setPage] = useState(1);
	const [loading, setLoading] = useState(true);
	const [sort, setSort] = useState<FavSort>("date_added");
	const [order, setOrder] = useState<SortOrder>("desc");

	const load = useCallback(
		async (p: number, append = false) => {
			setLoading(true);
			try {
				const data = await fetchFavourites(p, 20, sort, order);
				setSongs((prev) => (append ? [...prev, ...data.songs] : data.songs));
				setTotal(data.total);
				setPage(p);
			} catch {
				if (!append) setSongs([]);
			} finally {
				setLoading(false);
			}
		},
		[sort, order],
	);

	useEffect(() => {
		load(1);
	}, [load]);

	const handleUnfavourite = async (song: LibrarySong, e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			await toggleFavourite(song.id);
			setSongs((prev) => prev.filter((s) => s.id !== song.id));
			setTotal((prev) => prev - 1);
		} catch {
			// ignore
		}
	};

	const hasMore = songs.length < total;

	return (
		<div className="home-page">
			<header className="search-header">
				<h1>Chords</h1>
				<p className="tagline">Find chords. Play along.</p>
			</header>

			<TabBar />

			<div className="tab-content">
				<div className="library-tab">
					<div className="library-controls">
						<select className="library-select" value={sort} onChange={(e) => setSort(e.target.value as FavSort)}>
							<option value="date_added">Date Added</option>
							<option value="artist">Artist</option>
							<option value="song_name">Song Name</option>
						</select>
						<button className="order-toggle" onClick={() => setOrder((o) => (o === "asc" ? "desc" : "asc"))}>
							{order === "asc" ? "\u2191" : "\u2193"}
						</button>
					</div>

					{!loading && songs.length === 0 && <p className="no-results">No favourites yet. Open a song and tap the heart.</p>}

					<ul className="results-list">
						{songs.map((song) => (
							<li key={song.id} className="result-item">
								<button
									className="result-button library-item"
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
										<button className="fav-btn is-fav small" onClick={(e) => handleUnfavourite(song, e)}>
											{"\u2665"}
										</button>
										<span className="play-count">{song.sessionCount}x</span>
									</div>
								</button>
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
