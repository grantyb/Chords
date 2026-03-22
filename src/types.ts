export interface SongResult {
  songId: number;
  revisionId?: number;
  title: string;
  artist: string;
  chordsPresent?: boolean;
}

export interface ChordProLine {
  type: "line" | "section" | "comment";
  section?: string;
  chunks?: ChordChunk[];
  text?: string;
}

export interface ChordChunk {
  chord?: string;
  lyric: string;
}

export interface ParsedSong {
  title?: string;
  artist?: string;
  lines: ChordProLine[];
}
