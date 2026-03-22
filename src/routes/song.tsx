import { createRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { rootRoute } from "./__root";
import { parseChordPro } from "../chordpro";
import type { ParsedSong } from "../types";

interface SongSearch {
  revisionId: number;
}

export const songRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/song/$songId",
  validateSearch: (search: Record<string, unknown>): SongSearch => ({
    revisionId: Number(search.revisionId),
  }),
  component: SongPage,
});

async function fetchArtwork(
  artist: string,
  title: string,
): Promise<string | null> {
  try {
    const query = encodeURIComponent(`${artist} ${title}`);
    const res = await fetch(
      `/api/itunes/search?term=${query}&entity=song&limit=1`,
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data.results && data.results.length > 0) {
      // Get high-res artwork by replacing 100x100 with 600x600
      const url = data.results[0].artworkUrl100;
      return url ? url.replace("100x100", "600x600") : null;
    }
  } catch {
    // Artwork is non-critical
  }
  return null;
}

interface ChordProResult {
  raw: string;
  artist?: string;
  title?: string;
}

async function fetchChordPro(songId: string): Promise<ChordProResult> {
  const chordsRes = await fetch(`/api/songsterr/api/chords/${songId}`);
  if (!chordsRes.ok) throw new Error("Failed to fetch chord info");
  const chordsData = await chordsRes.json();

  const chordproKey = chordsData.chordpro;
  if (!chordproKey)
    throw new Error("No ChordPro data available for this song");

  const chordsRevisionId = chordsData.chordsRevisionId;

  const cpRes = await fetch(
    `/api/chordpro/${songId}/${chordsRevisionId}/${chordproKey}.chordpro`,
  );
  if (!cpRes.ok) throw new Error("Failed to fetch ChordPro data");
  const raw = await cpRes.text();
  return { raw, artist: chordsData.artist, title: chordsData.title };
}

function SongPage() {
  const { songId } = songRoute.useParams();
  const [song, setSong] = useState<ParsedSong | null>(null);
  const [artworkUrl, setArtworkUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<number>(0);

  // Render state — synced from animation refs
  const [activeChordIdx, setActiveChordIdx] = useState(0);
  const [chordProgress, setChordProgress] = useState(0);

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
    lastRenderedWords: -1,
  });

  useEffect(() => {
    fetchChordPro(songId)
      .then(({ raw, artist, title }) => {
        const parsed = parseChordPro(raw);
        // Use API metadata as fallback if ChordPro lacks directives
        if (!parsed.artist && artist) parsed.artist = artist;
        if (!parsed.title && title) parsed.title = title;
        setSong(parsed);
        const a = parsed.artist || artist;
        const t = parsed.title || title;
        if (a && t) {
          fetchArtwork(a, t).then(setArtworkUrl);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [songId]);

  // Couplet/paragraph boundaries: chord index at the start of each group
  // of consecutive non-empty lyric lines, separated by blank lines, sections, or comments
  const coupletStarts = useMemo(() => {
    if (!song) return [0];
    const starts: number[] = [0];
    let chordCount = 0;
    let inParagraph = false;
    for (const line of song.lines) {
      const isLyricLine =
        line.type === "line" && line.chunks && line.chunks.length > 0;
      const hasChords =
        isLyricLine && line.chunks!.some((c) => c.chord);

      if (isLyricLine && hasChords) {
        if (!inParagraph) {
          starts.push(chordCount);
          inParagraph = true;
        }
        for (const chunk of line.chunks!) {
          if (chunk.chord) chordCount++;
        }
      } else {
        // Blank line, section header, comment, or chord-less line — paragraph break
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

  const scrollToChord = useCallback((chordIdx: number) => {
    const el = chordElements.current[chordIdx];
    const container = scrollRef.current;
    if (!el || !container) return;
    const targetTop =
      el.offsetTop - container.clientHeight * 0.35;
    container.scrollTo({ top: targetTop, behavior: "smooth" });
  }, []);

  // Animation tick — stable callback, reads mutable refs only
  const tick = useCallback((time: number) => {
    const state = playRef.current;
    if (state.lastTime) {
      const delta = time - state.lastTime;
      state.elapsed += delta;

      const wordCount = chordWordCounts.current[state.chordIdx] ?? 1;
      const baseDuration = Math.max(500, wordCount * 350);
      const duration = baseDuration / speedRef.current;

      const rawProgress = Math.min(state.elapsed / duration, 1);
      const highlightCount = Math.ceil(rawProgress * wordCount);

      // Only trigger re-render when chord or highlighted word count changes
      if (
        state.chordIdx !== state.lastRenderedChord ||
        highlightCount !== state.lastRenderedWords
      ) {
        setActiveChordIdx(state.chordIdx);
        setChordProgress(rawProgress >= 1 ? 1 : highlightCount / wordCount);
        state.lastRenderedChord = state.chordIdx;
        state.lastRenderedWords = highlightCount;
      }

      if (rawProgress >= 1) {
        if (state.chordIdx < state.totalChords - 1) {
          state.chordIdx++;
          state.elapsed = 0;
          state.lastRenderedWords = -1;

          const el = chordElements.current[state.chordIdx];
          const container = scrollRef.current;
          if (el && container) {
            const targetTop =
              el.offsetTop - container.clientHeight * 0.35;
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
      const clamped = Math.max(
        0,
        Math.min(chordIdx, total > 0 ? total - 1 : 0),
      );
      playRef.current.chordIdx = clamped;
      playRef.current.elapsed = 0;
      playRef.current.lastRenderedChord = -1;
      playRef.current.lastRenderedWords = -1;
      setActiveChordIdx(clamped);
      setChordProgress(0);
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
    (chordIdx: number, lineIdx: number, lyric: string) =>
      (el: HTMLElement | null) => {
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
        const targetTop =
          el.offsetTop - container.clientHeight / 2 + el.offsetHeight / 2;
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
        <Link to="/" className="back-link">
          &larr; Back to search
        </Link>
      </div>
    );
  if (!song) return null;

  const activeLineIdx = chordToLineIdx.current[activeChordIdx] ?? -1;
  let chordCounter = 0;

  return (
    <div className="song-page">
      <nav className="song-nav">
        <Link to="/" className="back-link">
          &larr;
        </Link>
        <div className="song-info">
          {song.title && <span className="nav-title">{song.title}</span>}
          {song.artist && <span className="nav-artist">{song.artist}</span>}
        </div>
      </nav>

      <div className="scroll-container" ref={scrollRef}>
        <div className="song-content">
          <div className="song-hero">
            {artworkUrl && (
              <div
                className="song-hero-bg"
                style={{ backgroundImage: `url(${artworkUrl})` }}
              />
            )}
            <div className="song-hero-content">
              {artworkUrl && (
                <img
                  className="song-hero-artwork"
                  src={artworkUrl}
                  alt="Album artwork"
                />
              )}
              <div className="song-hero-text">
                {song.title && (
                  <h1 className="song-hero-title">{song.title}</h1>
                )}
                {song.artist && (
                  <p className="song-hero-artist">{song.artist}</p>
                )}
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
          </div>
          {song.lines.map((line, li) => {
            if (line.type === "section") {
              return (
                <div
                  key={li}
                  ref={registerLine(li)}
                  className="section-header"
                  onClick={() => handleLineClick(li)}
                >
                  {line.section}
                </div>
              );
            }
            if (line.type === "comment") {
              return (
                <div
                  key={li}
                  ref={registerLine(li)}
                  className="comment-line"
                  onClick={() => handleLineClick(li)}
                >
                  {line.text}
                </div>
              );
            }
            return (
              <div
                key={li}
                ref={registerLine(li)}
                className={`song-line ${li === activeLineIdx ? "active-line" : ""}`}
                onClick={() => handleLineClick(li)}
              >
                {line.chunks?.map((chunk, ci) => {
                  const idx = chunk.chord ? chordCounter++ : -1;
                  const isActive = idx === activeChordIdx;
                  const isPast = idx >= 0 && idx < activeChordIdx;
                  return (
                    <span key={ci} className="chunk">
                      {chunk.chord && (
                        <span
                          ref={
                            idx >= 0
                              ? registerChord(idx, li, chunk.lyric)
                              : undefined
                          }
                          className={`chord ${isActive ? "active" : ""} ${isPast ? "past" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (idx >= 0) handleChordClick(idx);
                          }}
                        >
                          {chunk.chord}
                        </span>
                      )}
                      <WordHighlight
                        text={chunk.lyric}
                        isActive={isActive}
                        isPast={isPast}
                        progress={isActive ? chordProgress : 0}
                      />
                    </span>
                  );
                })}
                {(!line.chunks || line.chunks.length === 0) && (
                  <span className="lyric">&nbsp;</span>
                )}
              </div>
            );
          })}
          <div className="scroll-padding" />
        </div>
      </div>

      <div className="controls">
        <button className="skip-btn" onClick={skipBack}>
          ⏮
        </button>
        <button
          className={`play-btn ${playing ? "playing" : ""}`}
          onClick={() => setPlaying((p) => !p)}
        >
          {playing ? "⏸" : "▶"}
        </button>
        <button className="skip-btn" onClick={skipForward}>
          ⏭
        </button>
        <div className="speed-controls">
          <button
            className="speed-btn"
            onClick={() => setSpeed((s) => Math.max(0.25, s - 0.25))}
          >
            −
          </button>
          <span className="speed-label">{speed.toFixed(2)}x</span>
          <button
            className="speed-btn"
            onClick={() => setSpeed((s) => Math.min(5, s + 0.25))}
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

function WordHighlight({
  text,
  isActive,
  isPast,
  progress,
}: {
  text: string;
  isActive: boolean;
  isPast: boolean;
  progress: number;
}) {
  if (!text) return null;

  if (isPast) {
    return <span className="lyric sung">{text}</span>;
  }

  if (!isActive) {
    return <span className="lyric">{text}</span>;
  }

  // Split into words preserving whitespace tokens
  const parts = text.split(/(\s+)/);
  const words = parts.filter((p) => p.trim());
  const highlightCount = Math.ceil(progress * words.length);

  let wordIdx = 0;
  return (
    <span className="lyric">
      {parts.map((part, i) => {
        if (!part.trim())
          return (
            <span key={i} className={wordIdx <= highlightCount ? "word-sung" : ""}>
              {part}
            </span>
          );
        const highlighted = wordIdx < highlightCount;
        wordIdx++;
        return (
          <span
            key={i}
            className={highlighted ? "word-sung" : "word-upcoming"}
          >
            {part}
          </span>
        );
      })}
    </span>
  );
}
