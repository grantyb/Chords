import { createRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, useRef, useCallback } from "react";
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

async function fetchChordPro(songId: string): Promise<string> {
  // Step 1: Get chord metadata to find the chordpro key
  const chordsRes = await fetch(`/api/songsterr/api/chords/${songId}`);
  if (!chordsRes.ok) throw new Error("Failed to fetch chord info");
  const chordsData = await chordsRes.json();

  const chordproKey = chordsData.chordpro;
  if (!chordproKey) throw new Error("No ChordPro data available for this song");

  const chordsRevisionId = chordsData.chordsRevisionId;

  // Step 2: Fetch the actual ChordPro content
  const cpRes = await fetch(
    `/api/chordpro/${songId}/${chordsRevisionId}/${chordproKey}.chordpro`,
  );
  if (!cpRes.ok) throw new Error("Failed to fetch ChordPro data");
  return cpRes.text();
}

function SongPage() {
  const { songId } = songRoute.useParams();
  const [song, setSong] = useState<ParsedSong | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Scroll state
  const [scrolling, setScrolling] = useState(false);
  const [speed, setSpeed] = useState(1); // pixels per frame tick
  const scrollRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

  // Active chord index for highlighting
  const [activeChordIdx, setActiveChordIdx] = useState(0);
  const chordElements = useRef<HTMLElement[]>([]);
  const lineElements = useRef<HTMLElement[]>([]);

  useEffect(() => {
    fetchChordPro(songId)
      .then((raw) => setSong(parseChordPro(raw)))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [songId]);

  // Auto-scroll loop
  const tick = useCallback(
    (time: number) => {
      if (!scrollRef.current) return;
      if (lastTimeRef.current) {
        const delta = time - lastTimeRef.current;
        // speed = px per 16ms frame, scale by actual delta
        const px = speed * (delta / 16);
        scrollRef.current.scrollTop += px;

        // Update active chord based on scroll position
        const scrollTop = scrollRef.current.scrollTop;
        const viewMid =
          scrollTop + scrollRef.current.clientHeight * 0.35;
        let closest = 0;
        let closestDist = Infinity;
        chordElements.current.forEach((el, i) => {
          if (el) {
            const dist = Math.abs(el.offsetTop - viewMid);
            if (dist < closestDist) {
              closestDist = dist;
              closest = i;
            }
          }
        });
        setActiveChordIdx(closest);
      }
      lastTimeRef.current = time;
      animRef.current = requestAnimationFrame(tick);
    },
    [speed],
  );

  useEffect(() => {
    if (scrolling) {
      lastTimeRef.current = 0;
      animRef.current = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(animRef.current);
    }
    return () => cancelAnimationFrame(animRef.current);
  }, [scrolling, tick]);

  const registerChord = useCallback(
    (idx: number) => (el: HTMLElement | null) => {
      if (el) chordElements.current[idx] = el;
    },
    [],
  );

  const registerLine = useCallback(
    (idx: number) => (el: HTMLElement | null) => {
      if (el) lineElements.current[idx] = el;
    },
    [],
  );

  const handleLineClick = useCallback(
    (lineIdx: number) => {
      const container = scrollRef.current;
      const el = lineElements.current[lineIdx];
      if (!container || !el) return;

      const targetTop =
        el.offsetTop - container.clientHeight / 2 + el.offsetHeight / 2;
      container.scrollTo({ top: targetTop, behavior: "smooth" });

      // Update active chord to the first chord in or before this line
      const lineTop = el.offsetTop;
      let bestIdx = 0;
      let bestDist = Infinity;
      chordElements.current.forEach((ce, i) => {
        if (ce) {
          const dist = Math.abs(ce.offsetTop - lineTop);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
      });
      setActiveChordIdx(bestIdx);
    },
    [],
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
          <div className="scroll-start-padding" />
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
            // Regular line with chords + lyrics
            return (
              <div
                key={li}
                ref={registerLine(li)}
                className="song-line"
                onClick={() => handleLineClick(li)}
              >
                {line.chunks?.map((chunk, ci) => {
                  const idx = chunk.chord ? chordCounter++ : -1;
                  return (
                    <span key={ci} className="chunk">
                      {chunk.chord && (
                        <span
                          ref={idx >= 0 ? registerChord(idx) : undefined}
                          className={`chord ${idx === activeChordIdx ? "active" : ""}`}
                        >
                          {chunk.chord}
                        </span>
                      )}
                      <span className="lyric">{chunk.lyric}</span>
                    </span>
                  );
                })}
                {(!line.chunks || line.chunks.length === 0) && (
                  <span className="lyric">&nbsp;</span>
                )}
              </div>
            );
          })}
          {/* Extra space at bottom so scrolling can continue past last line */}
          <div className="scroll-padding" />
        </div>
      </div>

      <div className="controls">
        <button
          className={`play-btn ${scrolling ? "playing" : ""}`}
          onClick={() => setScrolling((s) => !s)}
        >
          {scrolling ? "⏸" : "▶"}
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
