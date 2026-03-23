import { createRoute, useNavigate, Outlet } from "@tanstack/react-router";
import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { protectedLayout } from "./_protected";
import { parseChordPro } from "../chordpro";
import { HeartIcon } from "../components/HeartIcon";
import { EditChordsModal } from "../components/EditChordsModal";
import { fetchSongBySlug, recordSession, toggleFavourite, updateSongPrefs } from "../lib/api";
import type { ParsedSong, LibrarySong } from "../types";

interface SongContext {
	librarySong: LibrarySong | null;
	setLibrarySong: (song: LibrarySong) => void;
	song: ParsedSong | null;
	setSong: (song: ParsedSong) => void;
	resetPlayback: () => void;
}

const SongCtx = createContext<SongContext | null>(null);

export const playRoute = createRoute({
	getParentRoute: () => protectedLayout,
	path: "/play/$artistSlug/$titleSlug",
	component: SongPage,
});

export const editChordsRoute = createRoute({
	getParentRoute: () => playRoute,
	path: "/edit",
	component: EditChordsPage,
});


const TAB_LINE_RE = /^[A-Ga-g]#?\|/;

function isTabLine(line: { chunks?: { chord?: string; lyric: string }[] }): boolean {
	if (!line.chunks || line.chunks.length !== 1 || line.chunks[0].chord) return false;
	return TAB_LINE_RE.test(line.chunks[0].lyric);
}

function isProseLine(line: { chunks?: { chord?: string; lyric: string }[] }): boolean {
	if (!line.chunks || line.chunks.length === 0) return false;
	if (line.chunks.some((c) => c.chord)) return false;
	const text = line.chunks.map((c) => c.lyric).join("");
	if (!text.trim()) return false;
	return !TAB_LINE_RE.test(text);
}

function goBack(navigate: ReturnType<typeof useNavigate>) {
	if (window.history.length > 1) {
		window.history.back();
	} else {
		navigate({ to: "/chords" });
	}
}

function SongPage() {
	const { artistSlug, titleSlug } = playRoute.useParams();
	const [song, setSong] = useState<ParsedSong | null>(null);
	const [artworkUrl, setArtworkUrl] = useState<string | null>(null);
	const [librarySong, setLibrarySong] = useState<LibrarySong | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);

	const navigate = useNavigate();

	const [playing, setPlaying] = useState(false);
	const [speed, setSpeed] = useState(1);
	const scrollRef = useRef<HTMLDivElement>(null);
	const animRef = useRef<number>(0);
	const sessionRecorded = useRef(false);

	// Render state — synced from animation refs
	const [activeChordIdx, setActiveChordIdx] = useState(0);

	// DOM refs
	const chordElements = useRef<HTMLElement[]>([]);
	const chordToLineIdx = useRef<number[]>([]);
	const chordWordCounts = useRef<number[]>([]);
	const lineElements = useRef<HTMLElement[]>([]);

	// Mutable animation state (not React state, to avoid stale closures)
	const speedRef = useRef(speed);
	speedRef.current = speed;

	const playRef = useRef({
		chordIdx: 0,
		elapsed: 0,
		lastTime: 0,
		totalChords: 0,
		lastRenderedChord: -1,
	});

	useEffect(() => {
		(async () => {
			try {
				const libSong = await fetchSongBySlug(artistSlug, titleSlug);
				setLibrarySong(libSong);
				if (libSong.speed !== 1) setSpeed(libSong.speed);
				if (libSong.artworkUrl) setArtworkUrl(libSong.artworkUrl);

				const parsed = parseChordPro(libSong.chords);
				if (!parsed.artist) parsed.artist = libSong.artist;
				if (!parsed.title) parsed.title = libSong.title;
				setSong(parsed);
			} catch (err) {
				setError(err instanceof Error ? err.message : "Failed to load song");
			} finally {
				setLoading(false);
			}
		})();
	}, [artistSlug, titleSlug]);

	// Persist speed changes (debounced)
	const speedTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => {
		if (!librarySong) return;
		clearTimeout(speedTimerRef.current);
		speedTimerRef.current = setTimeout(() => {
			updateSongPrefs(librarySong.id, { speed }).catch(() => {});
		}, 800);
		return () => clearTimeout(speedTimerRef.current);
	}, [speed, librarySong]);

	// Couplet/paragraph boundaries
	const coupletStarts = useMemo(() => {
		if (!song) return [0];
		const starts: number[] = [0];
		let chordCount = 0;
		let inParagraph = false;
		for (const line of song.lines) {
			const isLyricLine = line.type === "line" && line.chunks && line.chunks.length > 0;
			const hasChords = isLyricLine && line.chunks!.some((c) => c.chord);

			if (isLyricLine && hasChords) {
				if (!inParagraph) {
					starts.push(chordCount);
					inParagraph = true;
				}
				for (const chunk of line.chunks!) {
					if (chunk.chord) chordCount++;
				}
			} else {
				inParagraph = false;
				if (line.type === "line" && line.chunks) {
					for (const chunk of line.chunks) {
						if (chunk.chord) chordCount++;
					}
				}
			}
		}
		return [...new Set(starts)];
	}, [song]);

	const uniqueChords = useMemo(() => {
		if (!song) return [];
		const seen = new Set<string>();
		for (const line of song.lines) {
			if (line.chunks) {
				for (const chunk of line.chunks) {
					if (chunk.chord) seen.add(chunk.chord);
				}
			}
		}
		return [...seen];
	}, [song]);

	const maxTabChars = useMemo(() => {
		if (!song) return 0;
		let max = 0;
		for (const line of song.lines) {
			if (isTabLine(line)) {
				max = Math.max(max, line.chunks![0].lyric.length);
			}
		}
		return max;
	}, [song]);

	const scrollToChord = useCallback((chordIdx: number) => {
		const el = chordElements.current[chordIdx];
		const container = scrollRef.current;
		if (!el || !container) return;
		const targetTop = el.offsetTop - container.clientHeight * 0.55;
		container.scrollTo({ top: targetTop, behavior: "smooth" });
	}, []);

	const tick = useCallback((time: number) => {
		const state = playRef.current;
		if (state.lastTime) {
			const delta = time - state.lastTime;
			state.elapsed += delta;

			const wordCount = chordWordCounts.current[state.chordIdx] ?? 1;
			const baseDuration = Math.max(500, wordCount * 350);
			const duration = baseDuration / speedRef.current;

			const rawProgress = Math.min(state.elapsed / duration, 1);

			if (state.chordIdx !== state.lastRenderedChord) {
				setActiveChordIdx(state.chordIdx);
				state.lastRenderedChord = state.chordIdx;
			}

			if (rawProgress >= 1) {
				if (state.chordIdx < state.totalChords - 1) {
					state.chordIdx++;
					state.elapsed = 0;

					const el = chordElements.current[state.chordIdx];
					const container = scrollRef.current;
					if (el && container) {
						const targetTop = el.offsetTop - container.clientHeight * 0.55;
						container.scrollTo({ top: targetTop, behavior: "smooth" });
					}
				} else {
					cancelAnimationFrame(animRef.current);
					setPlaying(false);
					return;
				}
			}
		}
		state.lastTime = time;
		animRef.current = requestAnimationFrame(tick);
	}, []);

	useEffect(() => {
		if (playing) {
			playRef.current.lastTime = 0;
			animRef.current = requestAnimationFrame(tick);
		} else {
			cancelAnimationFrame(animRef.current);
		}
		return () => cancelAnimationFrame(animRef.current);
	}, [playing, tick]);

	const seekToChord = useCallback(
		(chordIdx: number) => {
			const total = playRef.current.totalChords;
			const clamped = Math.max(0, Math.min(chordIdx, total > 0 ? total - 1 : 0));
			playRef.current.chordIdx = clamped;
			playRef.current.elapsed = 0;
			playRef.current.lastRenderedChord = -1;
			setActiveChordIdx(clamped);
			scrollToChord(clamped);
		},
		[scrollToChord],
	);

	const skipForward = useCallback(() => {
		const current = playRef.current.chordIdx;
		const next = coupletStarts.find((s) => s > current);
		seekToChord(next ?? playRef.current.totalChords - 1);
	}, [coupletStarts, seekToChord]);

	const skipBack = useCallback(() => {
		const current = playRef.current.chordIdx;
		let prev = 0;
		for (const s of coupletStarts) {
			if (s >= current) break;
			prev = s;
		}
		seekToChord(prev);
	}, [coupletStarts, seekToChord]);

	const registerChord = useCallback(
		(chordIdx: number, lineIdx: number, lyric: string) => (el: HTMLElement | null) => {
			if (el) {
				chordElements.current[chordIdx] = el;
				chordToLineIdx.current[chordIdx] = lineIdx;
				const words = lyric.trim().split(/\s+/).filter(Boolean);
				chordWordCounts.current[chordIdx] = Math.max(1, words.length);
				if (chordIdx >= playRef.current.totalChords) {
					playRef.current.totalChords = chordIdx + 1;
				}
			}
		},
		[],
	);

	const registerLine = useCallback(
		(idx: number) => (el: HTMLElement | null) => {
			if (el) lineElements.current[idx] = el;
		},
		[],
	);

	const handleChordClick = useCallback(
		(chordIdx: number) => {
			seekToChord(chordIdx);
		},
		[seekToChord],
	);

	const handleLineClick = useCallback(
		(lineIdx: number) => {
			const firstChord = chordToLineIdx.current.indexOf(lineIdx);
			if (firstChord >= 0) {
				seekToChord(firstChord);
			} else {
				const container = scrollRef.current;
				const el = lineElements.current[lineIdx];
				if (!container || !el) return;
				const targetTop = el.offsetTop - container.clientHeight / 2 + el.offsetHeight / 2;
				container.scrollTo({ top: targetTop, behavior: "smooth" });
			}
		},
		[seekToChord],
	);

	if (loading) return <div className="loading">Loading song...</div>;
	if (error)
		return (
			<div className="error-page">
				<p>{error}</p>
				<button className="back-link" onClick={() => goBack(navigate)}>
					&larr; Back
				</button>
			</div>
		);
	if (!song) return null;

	const activeLineIdx = chordToLineIdx.current[activeChordIdx] ?? -1;

	let chordCounter = 0;

	return (
		<div className="song-page">
			<nav className="song-nav">
				<button className="back-link" onClick={() => goBack(navigate)}>
					&larr;
				</button>
				<div className="song-info">
					{song.title && <span className="nav-title">{song.title}</span>}
					{song.artist && <span className="nav-artist">{song.artist}</span>}
				</div>
				{librarySong && (
					<>
						<button
							className="edit-btn"
							onClick={() => navigate({ to: "/play/$artistSlug/$titleSlug/edit", params: { artistSlug, titleSlug } })}
						>
							<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
						</button>
						<button
							className={`fav-btn ${librarySong.isFavourite ? "is-fav" : ""}`}
							onClick={() => {
								toggleFavourite(librarySong.id)
									.then(setLibrarySong)
									.catch(() => {});
							}}
						>
							<HeartIcon />
						</button>
					</>
				)}
			</nav>

			<div className="scroll-container" ref={scrollRef}>
				<div className="song-content" style={maxTabChars ? { '--max-tab-chars': maxTabChars } as React.CSSProperties : undefined}>
					<div className="song-hero">
						{artworkUrl && <div className="song-hero-bg" style={{ backgroundImage: `url(${artworkUrl})` }} />}
						<div className="song-hero-content">
							<div className="song-hero-lockup">
								{artworkUrl && <img className="song-hero-artwork" src={artworkUrl} alt="Album artwork" />}
								<div className="song-hero-text">
									{song.title && <h1 className="song-hero-title">{song.title}</h1>}
									{song.artist && <p className="song-hero-artist">{song.artist}</p>}
								</div>
							</div>
							{uniqueChords.length > 0 && (
								<div className="song-hero-chords">
									{uniqueChords.map((chord) => (
										<span key={chord} className="song-hero-chord">
											{chord}
										</span>
									))}
								</div>
							)}
						</div>
					</div>
					{song.lines.map((line, li) => {
						if (line.type === "section") {
							return (
								<div key={li} ref={registerLine(li)} className="section-header" onClick={() => handleLineClick(li)}>
									{line.section}
								</div>
							);
						}
						if (line.type === "comment") {
							return (
								<div key={li} ref={registerLine(li)} className="comment-line" onClick={() => handleLineClick(li)}>
									{line.text}
								</div>
							);
						}
						const tab = isTabLine(line);
						const prose = !tab && isProseLine(line);
						return (
							<div key={li} ref={registerLine(li)} className={`song-line${tab ? " tab-line" : ""}${prose ? " prose-line" : ""}${li === activeLineIdx ? " active-line" : ""}`} onClick={() => handleLineClick(li)}>
								{line.chunks?.map((chunk, ci) => {
									const idx = chunk.chord ? chordCounter++ : -1;
									const onActiveLine = li === activeLineIdx;
									return (
										<span key={ci} className="chunk">
											{chunk.chord && (
												<span
													ref={idx >= 0 ? registerChord(idx, li, chunk.lyric) : undefined}
													className={`chord ${onActiveLine ? "active" : ""}`}
													onClick={(e) => {
														e.stopPropagation();
														if (idx >= 0) handleChordClick(idx);
													}}
												>
													{chunk.chord}
												</span>
											)}
											<span className="lyric">{chunk.lyric}</span>
										</span>
									);
								})}
								{(!line.chunks || line.chunks.length === 0) && <span className="lyric">&nbsp;</span>}
							</div>
						);
					})}
					<div className="scroll-padding" />
				</div>
			</div>

			<div className="controls">
				<button className="skip-btn" onClick={skipBack}>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="2" y="4" width="3" height="16" /><polygon points="22,4 9,12 22,20" /><polygon points="13,4 0,12 13,20" transform="translate(5,0)" /></svg>
				</button>
				<button
					className={`play-btn ${playing ? "playing" : ""}`}
					onClick={() => {
						setPlaying((p) => {
							if (!p && librarySong && !sessionRecorded.current) {
								sessionRecorded.current = true;
								recordSession(librarySong.id)
									.then(setLibrarySong)
									.catch(() => {});
							}
							return !p;
						});
					}}
				>
					{playing ? (
						<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="3" width="5" height="18" rx="1" /><rect x="14" y="3" width="5" height="18" rx="1" /></svg>
					) : (
						<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 21,12 5,21" /></svg>
					)}
				</button>
				<button className="skip-btn" onClick={skipForward}>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="2,4 15,12 2,20" /><polygon points="11,4 24,12 11,20" transform="translate(-4,0)" /><rect x="19" y="4" width="3" height="16" /></svg>
				</button>
				<div className="speed-controls">
					<button className="speed-btn" onClick={() => setSpeed((s) => Math.max(0.05, Math.round((s - 0.05) * 100) / 100))}>
						−
					</button>
					<span className="speed-label">{speed.toFixed(2)}x</span>
					<button className="speed-btn" onClick={() => setSpeed((s) => Math.min(5, Math.round((s + 0.05) * 100) / 100))}>
						+
					</button>
				</div>
			</div>

			<SongCtx.Provider value={{
				librarySong,
				setLibrarySong,
				song,
				setSong,
				resetPlayback: () => {
					playRef.current.chordIdx = 0;
					playRef.current.elapsed = 0;
					playRef.current.lastRenderedChord = -1;
					playRef.current.totalChords = 0;
					chordElements.current = [];
					chordToLineIdx.current = [];
					chordWordCounts.current = [];
					setActiveChordIdx(0);
				},
			}}>
				<Outlet />
			</SongCtx.Provider>
		</div>
	);
}

function EditChordsPage() {
	const ctx = useContext(SongCtx)!;
	const navigate = useNavigate();
	const { artistSlug, titleSlug } = playRoute.useParams();

	const closeEditor = () => {
		if (window.history.length > 1) {
			window.history.back();
		} else {
			navigate({ to: "/play/$artistSlug/$titleSlug", params: { artistSlug, titleSlug }, replace: true });
		}
	};

	if (!ctx.librarySong) return null;

	return (
		<EditChordsModal
			chords={ctx.librarySong.chords}
			onClose={closeEditor}
			onSave={async (newChords) => {
				const updated = await updateSongPrefs(ctx.librarySong!.id, { chords: newChords });
				ctx.setLibrarySong(updated);
				const parsed = parseChordPro(newChords);
				if (!parsed.artist) parsed.artist = updated.artist;
				if (!parsed.title) parsed.title = updated.title;
				ctx.setSong(parsed);
				ctx.resetPlayback();
				closeEditor();
			}}
		/>
	);
}
