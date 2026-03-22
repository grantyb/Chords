import type { ParsedSong, ChordProLine, ChordChunk } from "./types";

/**
 * Parses ChordPro formatted text into structured song data.
 *
 * ChordPro format:
 *   {title: Song Name}
 *   {artist: Artist Name}
 *   {comment: some comment}
 *   [Am]Lyrics with [G]chords inline
 *   {start_of_chorus}
 *   ...
 *   {end_of_chorus}
 */
export function parseChordPro(raw: string): ParsedSong {
  const lines = raw.split(/\r?\n/);
  const result: ParsedSong = { lines: [] };

  let inSection: string | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      result.lines.push({ type: "line", chunks: [] });
      continue;
    }

    // Directive: {key: value} or {key}
    const directive = trimmed.match(/^\{(\w+)(?:[:\s]\s*(.+?))?\}$/);
    if (directive) {
      const [, key, value] = directive;
      const k = key.toLowerCase();

      if (k === "title" || k === "t") {
        result.title = value;
      } else if (k === "artist") {
        result.artist = value;
      } else if (k === "comment" || k === "c" || k === "ci") {
        result.lines.push({ type: "comment", text: value || "" });
      } else if (
        k === "start_of_chorus" ||
        k === "soc" ||
        k === "start_of_verse" ||
        k === "sov" ||
        k === "start_of_bridge" ||
        k === "sob"
      ) {
        const sectionName =
          value ||
          (k.includes("chorus")
            ? "Chorus"
            : k.includes("verse")
              ? "Verse"
              : "Bridge");
        inSection = sectionName;
        result.lines.push({ type: "section", section: sectionName });
      } else if (
        k === "end_of_chorus" ||
        k === "eoc" ||
        k === "end_of_verse" ||
        k === "eov" ||
        k === "end_of_bridge" ||
        k === "eob"
      ) {
        inSection = null;
      } else if (k === "define" || k === "key" || k === "capo" || k === "tempo" || k === "time") {
        // metadata we can show as a comment
        if (value) {
          result.lines.push({
            type: "comment",
            text: `${k}: ${value}`,
          });
        }
      }
      // Ignore other directives
      continue;
    }

    // Section header shorthand like "Chorus:" or "Verse 2:"
    const sectionMatch = trimmed.match(
      /^(Chorus|Verse|Bridge|Intro|Outro|Pre-Chorus|Interlude|Solo|Tag)(\s*\d*)\s*:?\s*$/i,
    );
    if (sectionMatch) {
      const name = sectionMatch[1] + (sectionMatch[2] || "");
      inSection = name;
      result.lines.push({ type: "section", section: name });
      continue;
    }

    // Regular line — parse [Chord]lyrics
    const chunks = parseLineChords(trimmed);
    const parsed: ChordProLine = { type: "line", chunks };
    if (inSection) parsed.section = inSection;
    result.lines.push(parsed);
  }

  return result;
}

function parseLineChords(line: string): ChordChunk[] {
  const chunks: ChordChunk[] = [];
  const regex = /\[([^\]]*)\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    // Text before this chord (if any and no preceding chord)
    if (match.index > lastIndex) {
      const textBefore = line.slice(lastIndex, match.index);
      if (chunks.length > 0) {
        // Append to previous chunk's lyric
        chunks[chunks.length - 1].lyric += textBefore;
      } else {
        chunks.push({ lyric: textBefore });
      }
    }
    // Start new chunk with this chord
    chunks.push({ chord: match[1], lyric: "" });
    lastIndex = regex.lastIndex;
  }

  // Remaining text after last chord
  if (lastIndex < line.length) {
    const remaining = line.slice(lastIndex);
    if (chunks.length > 0) {
      chunks[chunks.length - 1].lyric += remaining;
    } else {
      chunks.push({ lyric: remaining });
    }
  }

  // If the line had no chords at all
  if (chunks.length === 0) {
    chunks.push({ lyric: line });
  }

  return chunks;
}
