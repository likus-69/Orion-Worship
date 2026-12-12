import { describe, expect, it } from "vitest";

import {
  collectSongKeys,
  isUserSong,
  searchSongs,
  songSlideCount,
  songToServiceItem,
  songToSlides,
  songLibrary,
  type Song,
} from "./song-library";

// Tests for the pure helpers in song-library.ts. These functions convert songs
// into slides / service items and power the search + filter UI. They have no
// side effects and no storage dependencies, so they're the highest-value
// functions to lock down with tests.

const sampleSong: Song = {
  id: "sample-grace",
  title: "Sample Grace",
  author: "Test Author",
  key: "G",
  bpm: 90,
  category: "hymn",
  tags: ["grace", "test"],
  ccli: "1234567",
  copyright: "© Test Publisher",
  sections: [
    { id: "v1", kind: "verse", label: "Verse 1", lines: ["Line one", "Line two"] },
    { id: "c1", kind: "chorus", label: "Chorus", lines: ["Chorus line"] },
    { id: "b1", kind: "bridge", label: "Bridge", lines: ["Bridge line a", "Bridge line b"] },
  ],
} as unknown as Song;

describe("songToSlides", () => {
  it("produces one slide per section", () => {
    const slides = songToSlides(sampleSong);
    expect(slides).toHaveLength(3);
  });

  it("uses the section label as the slide label", () => {
    const slides = songToSlides(sampleSong);
    expect(slides.map((s) => s.label)).toEqual(["Verse 1", "Chorus", "Bridge"]);
  });

  it("builds slide ids as songId-sectionId", () => {
    const slides = songToSlides(sampleSong);
    expect(slides.map((s) => s.id)).toEqual([
      "sample-grace-v1",
      "sample-grace-c1",
      "sample-grace-b1",
    ]);
  });

  it("marks all slides as lyrics kind", () => {
    for (const slide of songToSlides(sampleSong)) {
      expect(slide.kind).toBe("lyrics");
    }
  });

  it("uses copyright as attribution when present", () => {
    const slides = songToSlides(sampleSong);
    expect(slides[0]?.attribution).toBe("© Test Publisher");
  });

  it("falls back to author when copyright is absent", () => {
    // Omit copyright entirely (exactOptionalPropertyTypes forbids
    // explicitly setting it to undefined).
    const { copyright: _omit, ...noCopyright } = sampleSong;
    void _omit;
    const slides = songToSlides(noCopyright);
    expect(slides[0]?.attribution).toBe("Test Author");
  });

  it("copies lines so mutations to the source don't leak", () => {
    const song = { ...sampleSong };
    const slides = songToSlides(song);
    song.sections[0]!.lines.push("MUTATED");
    expect(slides[0]?.lines).toEqual(["Line one", "Line two"]);
  });
});

describe("songToServiceItem", () => {
  it("prefixes the id with song-", () => {
    const item = songToServiceItem(sampleSong);
    expect(item.id).toBe("song-sample-grace");
  });

  it("sets kind to song", () => {
    expect(songToServiceItem(sampleSong).kind).toBe("song");
  });

  it("formats the subtitle as author · Key of X", () => {
    expect(songToServiceItem(sampleSong).subtitle).toBe("Test Author · Key of G");
  });

  it("has the same number of slides as sections", () => {
    expect(songToServiceItem(sampleSong).slides).toHaveLength(sampleSong.sections.length);
  });
});

describe("searchSongs", () => {
  it("returns the full list when no query or filters are given", () => {
    expect(searchSongs({}, songLibrary)).toHaveLength(songLibrary.length);
  });

  it("matches by title (case-insensitive)", () => {
    const results = searchSongs({ query: "amazing" }, songLibrary);
    expect(results.length).toBeGreaterThanOrEqual(1);
    // At least one result has "amazing" somewhere in its searchable text.
    expect(results.some((s) => s.title.toLowerCase().includes("amazing"))).toBe(true);
  });

  it("matches by author", () => {
    const results = searchSongs({ query: "newton" }, songLibrary);
    expect(results.some((s) => s.author.toLowerCase().includes("newton"))).toBe(true);
  });

  it("matches by lyric content", () => {
    const results = searchSongs({ query: "sweet the sound" }, songLibrary);
    expect(results.some((s) => s.id === "amazing-grace")).toBe(true);
  });

  it("filters by category", () => {
    const results = searchSongs({ category: "hymn" }, songLibrary);
    expect(results.every((s) => s.category === "hymn")).toBe(true);
  });

  it("filters by key", () => {
    const results = searchSongs({ songKey: "G" }, songLibrary);
    expect(results.every((s) => s.key === "G")).toBe(true);
  });

  it("combines query + category + key", () => {
    const results = searchSongs({ query: "grace", category: "hymn", songKey: "G" }, songLibrary);
    expect(results.length).toBeGreaterThanOrEqual(0);
    for (const s of results) {
      expect(s.category).toBe("hymn");
      expect(s.key).toBe("G");
    }
  });

  it("returns empty array for a query that matches nothing", () => {
    expect(searchSongs({ query: "zzz-no-such-song-zzz" }, songLibrary)).toEqual([]);
  });
});

describe("songSlideCount", () => {
  it("equals the number of sections", () => {
    expect(songSlideCount(sampleSong)).toBe(sampleSong.sections.length);
  });

  it("returns 0 for a song with no sections", () => {
    const empty = { ...sampleSong, sections: [] } as Song;
    expect(songSlideCount(empty)).toBe(0);
  });
});

describe("collectSongKeys", () => {
  it("returns the sorted union of keys across lists", () => {
    const a = [{ ...sampleSong, key: "G" }] as Song[];
    const b = [{ ...sampleSong, key: "D" }] as Song[];
    const c = [{ ...sampleSong, key: "G" }] as Song[];
    expect(collectSongKeys(a, b, c)).toEqual(["D", "G"]);
  });

  it("deduplicates keys within a single list", () => {
    const list = [
      { ...sampleSong, key: "A" },
      { ...sampleSong, key: "A" },
    ] as Song[];
    expect(collectSongKeys(list)).toEqual(["A"]);
  });

  it("returns an empty array for no input", () => {
    expect(collectSongKeys()).toEqual([]);
  });
});

describe("isUserSong", () => {
  it("returns true for songs with the user- id prefix", () => {
    expect(isUserSong({ ...sampleSong, id: "user-abc" } as Song)).toBe(true);
  });

  it("returns false for seed songs", () => {
    expect(isUserSong({ ...sampleSong, id: "amazing-grace" } as Song)).toBe(false);
  });
});
