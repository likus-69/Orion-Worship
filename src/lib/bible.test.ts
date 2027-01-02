import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  BIBLE_VERSIONS,
  BOOKS,
  chunkVerses,
  findBook,
  formatReference,
  mergeRanges,
  parseReference,
  passageToItem,
  versesIn,
  type Bible,
  type Reference,
} from "./bible";

function readBible(id: string): Bible {
  return JSON.parse(
    readFileSync(path.join(__dirname, "../../public/bibles", `${id}.json`), "utf8"),
  );
}

const ok = (text: string): Reference => {
  const result = parseReference(text);
  if (!result.ok) throw new Error(`"${text}" did not parse: ${result.reason}`);
  return result.reference;
};

describe("books", () => {
  it("has the 66 books in order", () => {
    expect(BOOKS).toHaveLength(66);
    expect(BOOKS[0]).toBe("Genesis");
    expect(BOOKS[18]).toBe("Psalms");
    expect(BOOKS[42]).toBe("John");
    expect(BOOKS[65]).toBe("Revelation");
  });

  it.each([
    ["john", 42],
    ["Jn", 42],
    ["1 john", 61],
    ["I John", 61],
    ["first john", 61],
    ["1john", 61],
    ["2 Cor", 46],
    ["ii corinthians", 46],
    ["Song of Songs", 21],
    ["psalm", 18],
    ["Rev", 65],
    ["gen", 0],
    ["phil", 49],
    ["philem", 56],
  ])("finds %s", (text, book) => {
    expect(findBook(text)).toEqual({ book });
  });

  it("offers choices when a start fits several books", () => {
    const found = findBook("jo");
    expect(found && "candidates" in found && found.candidates.length).toBeGreaterThan(3);
    expect(findBook("xyz")).toBeNull();
  });
});

describe("parseReference", () => {
  it("reads a single verse, a range, and several ranges", () => {
    expect(ok("John 3:16")).toEqual({ book: 42, chapter: 3, ranges: [[16, 16]] });
    expect(ok("jn3:16-18")).toEqual({ book: 42, chapter: 3, ranges: [[16, 18]] });
    expect(ok("Romans 8:1, 28-30")).toEqual({
      book: 44,
      chapter: 8,
      ranges: [
        [1, 1],
        [28, 30],
      ],
    });
    expect(ok("Ps 23:1\u20133")).toEqual({ book: 18, chapter: 23, ranges: [[1, 3]] });
  });

  it("reads a whole chapter, or a whole book's first chapter", () => {
    expect(ok("Psalm 23")).toEqual({ book: 18, chapter: 23, ranges: null });
    expect(ok("1 Cor 13")).toEqual({ book: 45, chapter: 13, ranges: null });
    expect(ok("Jude")).toEqual({ book: 64, chapter: 1, ranges: null });
  });

  it("says what is wrong", () => {
    expect(parseReference("")).toEqual({ ok: false, reason: "empty" });
    expect(parseReference("Zzz 3:1")).toEqual({ ok: false, reason: "book" });
    expect(parseReference("John 3:18-16")).toEqual({ ok: false, reason: "format" });
    expect(parseReference("John 0")).toEqual({ ok: false, reason: "format" });
    const ambiguous = parseReference("jo 3");
    expect(!ambiguous.ok && ambiguous.reason).toBe("ambiguous");
  });

  it("merges touching ranges", () => {
    expect(
      mergeRanges([
        [5, 6],
        [1, 2],
        [3, 4],
        [9, 9],
      ]),
    ).toEqual([
      [1, 6],
      [9, 9],
    ]);
    expect(ok("John 3:1-3,4-5").ranges).toEqual([[1, 5]]);
  });

  it("writes references back out", () => {
    expect(formatReference(ok("john 3:16-18"))).toBe("John 3:16\u201318");
    expect(formatReference(ok("psalms 23"))).toBe("Psalm 23");
    expect(formatReference(ok("romans 8:1,28-30"))).toBe("Romans 8:1, 28\u201330");
  });
});

describe("passages", () => {
  const tiny: Bible = {
    id: "TST",
    name: "Test Bible",
    license: "none",
    books: BOOKS.map(() => [[]]),
  };
  tiny.books[42] = [
    [],
    [],
    ["First verse.", "Second verse.", "", "Fourth verse.", "x".repeat(300), "Sixth."],
  ];

  it("skips verses a translation leaves out", () => {
    const verses = versesIn(tiny, ok("John 3:1-4"));
    expect(verses.map((v) => v.number)).toEqual([1, 2, 4]);
  });

  it("splits long passages into slides", () => {
    const verses = versesIn(tiny, ok("John 3"));
    const chunks = chunkVerses(verses);
    expect(chunks.map((c) => c.map((v) => v.number))).toEqual([[1, 2, 4], [5], [6]]);
    expect(chunkVerses(verses, 1000, 2).map((c) => c.length)).toEqual([2, 2, 1]);
  });

  it("builds a scripture item with numbered verses and the version shown", () => {
    const item = passageToItem(tiny, ok("John 3:1-2"))!;
    expect(item.kind).toBe("scripture");
    expect(item.title).toBe("John 3:1\u20132");
    expect(item.subtitle).toBe("Test Bible \u00b7 TST");
    expect(item.slides).toHaveLength(1);
    expect(item.slides[0]).toMatchObject({
      kind: "scripture",
      label: "Verses 1\u20132",
      lines: ["\u00b9 First verse.", "\u00b2 Second verse."],
      attribution: "John 3:1\u20132 \u00b7 TST",
    });
  });

  it("leaves out verse numbers for a single verse", () => {
    const item = passageToItem(tiny, ok("John 3:2"))!;
    expect(item.slides[0]!.lines).toEqual(["Second verse."]);
    expect(item.slides[0]!.label).toBe("Verse 2");
  });

  it("gives the same id for the same passage, and different ids otherwise", () => {
    const a = passageToItem(tiny, ok("John 3:1-2"))!;
    expect(passageToItem(tiny, ok("jn 3:1-2"))!.id).toBe(a.id);
    expect(passageToItem(tiny, ok("John 3:1-4"))!.id).not.toBe(a.id);
  });

  it("returns nothing for a passage with no text", () => {
    expect(passageToItem(tiny, ok("John 9:1"))).toBeNull();
    expect(passageToItem(tiny, ok("John 3:3"))).toBeNull();
  });
});

describe("the bundled Bibles", () => {
  it.each(BIBLE_VERSIONS.map((v) => v.id))("%s is complete", (id) => {
    const bible = readBible(id);
    expect(bible.id).toBe(id);
    expect(bible.books).toHaveLength(66);
    expect(bible.books[0]).toHaveLength(50); // Genesis
    expect(bible.books[18]).toHaveLength(150); // Psalms
    expect(bible.books[64]).toHaveLength(1); // Jude
    expect(bible.books.flat(2).filter(Boolean).length).toBeGreaterThan(31000);
    expect(bible.license).not.toBe("");
  });

  it("has John 3:16 in the King James Version", () => {
    const item = passageToItem(readBible("KJV"), ok("John 3:16"))!;
    expect(item.slides[0]!.lines[0]).toMatch(/^For God so loved the world/);
  });

  it("builds a chapter of slides that each fit on a screen", () => {
    const item = passageToItem(readBible("BSB"), ok("Psalm 23"))!;
    expect(item.slides.length).toBeGreaterThan(1);
    for (const slide of item.slides) {
      expect(slide.lines.join(" ").length).toBeLessThan(420);
    }
  });
});
