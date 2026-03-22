import { createRoute, useNavigate } from "@tanstack/react-router";
import { useState, useCallback } from "react";
import { rootRoute } from "./__root";
import type { SongResult } from "../types";

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: SearchPage,
});

function SearchPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SongResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const search = useCallback(async () => {
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setSearched(true);
    try {
      const res = await fetch(
        `/api/songsterr/api/songs?pattern=${encodeURIComponent(q)}`,
      );
      if (!res.ok) throw new Error("Search failed");
      const data = await res.json();
      setResults(data);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    search();
  };

  return (
    <div className="search-page">
      <header className="search-header">
        <h1>Chords</h1>
        <p className="tagline">Find chords. Play along.</p>
      </header>

      <form onSubmit={handleSubmit} className="search-form">
        <input
          type="search"
          className="search-input"
          placeholder="Search songs, artists..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <button type="submit" className="search-button" disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      {searched && !loading && results.length === 0 && (
        <p className="no-results">No results found. Try a different search.</p>
      )}

      {results.length > 0 && (
        <ul className="results-list">
          {results.map((song) => (
            <li key={`${song.songId}-${song.revisionId ?? 0}`} className="result-item">
              <button
                className="result-button"
                onClick={() =>
                  navigate({
                    to: "/song/$songId",
                    params: { songId: String(song.songId) },
                    search: { revisionId: song.revisionId },
                  })
                }
              >
                <span className="song-title">{song.title}</span>
                <span className="song-artist">{song.artist}</span>
                {song.chordsPresent && (
                  <span className="has-chords">chords</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
