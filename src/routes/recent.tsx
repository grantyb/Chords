import { createRoute, useNavigate } from "@tanstack/react-router";
import { useState, useCallback, useEffect } from "react";
import { rootRoute } from "./__root";
import { TabBar } from "../components/TabBar";
import { fetchRecent } from "../lib/api";
import type { LibrarySong } from "../types";

export const recentRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/recent",
	component: RecentPage,
});

function RecentPage() {
	const navigate = useNavigate();
	const [songs, setSongs] = useState<LibrarySong[]>([]);
	const [total, setTotal] = useState(0);
	const [page, setPage] = useState(1);
	const [loading, setLoading] = useState(true);
	const [favouritesFirst, setFavouritesFirst] = useState(false);

	const load = useCallback(
		async (p: number, append = false) => {
			setLoading(true);
			try {
				const data = await fetchRecent(p, 20, favouritesFirst);
				setSongs((prev) => (append ? [...prev, ...data.songs] : data.songs));
				setTotal(data.total);
				setPage(p);
			} catch {
				if (!append) setSongs([]);
			} finally {
				setLoading(false);
			}
		},
		[favouritesFirst],
	);

	useEffect(() => {
		load(1);
	}, [load]);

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
						<label className="library-toggle">
							<input type="checkbox" checked={favouritesFirst} onChange={(e) => setFavouritesFirst(e.target.checked)} />
							Favourites first
						</label>
					</div>

					{!loading && songs.length === 0 && <p className="no-results">No recently played songs yet.</p>}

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
										{song.isFavourite && <span className="fav-badge">{"\u2665"}</span>}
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
