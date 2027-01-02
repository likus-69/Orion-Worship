// Bible text, reference parsing, and turning a passage into service slides.
//
// The texts are files in public/bibles/ (see scripts/build-bibles.mjs), loaded
// on demand. `books[book][chapter][verse - 1]` is the verse text; a translation
// that leaves a verse out has "" there.

import type { ServiceItem, Slide } from "./service-tab";

export interface Bible {
  id: string;
  name: string;
  license: string;
  books: string[][][];
}

export const BIBLE_VERSIONS = [
  { id: "KJV", name: "King James Version" },
  { id: "BSB", name: "Berean Standard Bible" },
  { id: "NHEB", name: "New Heart English Bible" },
  { id: "ASV", name: "American Standard Version" },
] as const;

export type VerseRange = [from: number, to: number];

export interface Verse {
  number: number;
  text: string;
}

// ---------------------------------------------------------------------------
// Books
// ---------------------------------------------------------------------------

// name, then other ways people write it.
const BOOK_DATA: Array<[string, ...string[]]> = [
  ["Genesis", "gen", "ge", "gn"],
  ["Exodus", "exod", "exo", "ex"],
  ["Leviticus", "lev", "le", "lv"],
  ["Numbers", "num", "nu", "nm", "nb"],
  ["Deuteronomy", "deut", "de", "dt"],
  ["Joshua", "josh", "jos", "jsh"],
  ["Judges", "judg", "jdg", "jg", "jdgs"],
  ["Ruth", "ru", "rth"],
  ["1 Samuel", "1 sam", "1 sm", "1 sa"],
  ["2 Samuel", "2 sam", "2 sm", "2 sa"],
  ["1 Kings", "1 kgs", "1 ki"],
  ["2 Kings", "2 kgs", "2 ki"],
  ["1 Chronicles", "1 chron", "1 chr", "1 ch"],
  ["2 Chronicles", "2 chron", "2 chr", "2 ch"],
  ["Ezra", "ezr"],
  ["Nehemiah", "neh", "ne"],
  ["Esther", "est", "esth"],
  ["Job", "jb"],
  ["Psalms", "psalm", "ps", "psa", "pss", "psm"],
  ["Proverbs", "prov", "pr", "prv"],
  ["Ecclesiastes", "eccl", "ecc", "eccles", "qoh"],
  ["Song of Solomon", "song", "sos", "song of songs", "ss", "canticles"],
  ["Isaiah", "isa", "is"],
  ["Jeremiah", "jer", "je", "jr"],
  ["Lamentations", "lam", "la"],
  ["Ezekiel", "ezek", "eze", "ezk"],
  ["Daniel", "dan", "da", "dn"],
  ["Hosea", "hos", "ho"],
  ["Joel", "jl"],
  ["Amos", "am"],
  ["Obadiah", "obad", "ob"],
  ["Jonah", "jon", "jnh"],
  ["Micah", "mic", "mc"],
  ["Nahum", "nah", "na"],
  ["Habakkuk", "hab", "hb"],
  ["Zephaniah", "zeph", "zep", "zp"],
  ["Haggai", "hag", "hg"],
  ["Zechariah", "zech", "zec", "zc"],
  ["Malachi", "mal", "ml"],
  ["Matthew", "matt", "mt"],
  ["Mark", "mrk", "mk", "mr"],
  ["Luke", "luk", "lk"],
  ["John", "jhn", "jn"],
  ["Acts", "act", "ac"],
  ["Romans", "rom", "ro", "rm"],
  ["1 Corinthians", "1 cor", "1 co"],
  ["2 Corinthians", "2 cor", "2 co"],
  ["Galatians", "gal", "ga"],
  ["Ephesians", "eph", "ephes"],
  ["Philippians", "phil", "php", "pp"],
  ["Colossians", "col"],
  ["1 Thessalonians", "1 thess", "1 thes", "1 th"],
  ["2 Thessalonians", "2 thess", "2 thes", "2 th"],
  ["1 Timothy", "1 tim", "1 ti"],
  ["2 Timothy", "2 tim", "2 ti"],
  ["Titus", "tit"],
  ["Philemon", "philem", "phm", "pm"],
  ["Hebrews", "heb"],
  ["James", "jas", "jm"],
  ["1 Peter", "1 pet", "1 pe", "1 pt"],
  ["2 Peter", "2 pet", "2 pe", "2 pt"],
  ["1 John", "1 jn", "1 jhn"],
  ["2 John", "2 jn", "2 jhn"],
  ["3 John", "3 jn", "3 jhn"],
  ["Jude", "jud"],
  ["Revelation", "rev", "re", "the revelation", "revelation of john"],
];

export const BOOKS = BOOK_DATA.map(([name]) => name);
export const OLD_TESTAMENT_BOOKS = 39;

/** Letters and digits only, with a spelled-out or roman number in front made a digit. */
function normalize(text: string): string {
  const lower = text
    .toLowerCase()
    .replace(/[.\u2019']/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const numbered = lower
    .replace(/^(first|1st|i)\s+/, "1 ")
    .replace(/^(second|2nd|ii)\s+/, "2 ")
    .replace(/^(third|3rd|iii)\s+/, "3 ");
  return numbered.replace(/[^a-z0-9]/g, "");
}

const EXACT = new Map<string, number>();
BOOK_DATA.forEach(([name, ...aliases], index) => {
  for (const form of [name, ...aliases]) EXACT.set(normalize(form), index);
});
const NORMALIZED_NAMES = BOOKS.map(normalize);

export type BookMatch = { book: number } | { candidates: number[] } | null;

/** Find a book from what was typed: a name, an abbreviation, or the start of a name. */
export function findBook(text: string): BookMatch {
  const key = normalize(text);
  if (key === "") return null;
  const exact = EXACT.get(key);
  if (exact !== undefined) return { book: exact };
  const candidates = NORMALIZED_NAMES.flatMap((name, index) =>
    name.startsWith(key) ? [index] : [],
  );
  if (candidates.length === 1) return { book: candidates[0]! };
  return candidates.length > 1 ? { candidates } : null;
}

// ---------------------------------------------------------------------------
// References
// ---------------------------------------------------------------------------

export interface Reference {
  book: number;
  chapter: number;
  /** Null means the whole chapter. */
  ranges: VerseRange[] | null;
}

export type ParseResult =
  | { ok: true; reference: Reference }
  | { ok: false; reason: "empty" | "book" | "ambiguous" | "format"; candidates?: number[] };

const DASH = /[\u2013\u2014\u2212]/g;

/** Read "John 3:16-18", "1 cor 13", "Ps 23:1-3,5" and the like. */
export function parseReference(input: string): ParseResult {
  const text = input.replace(DASH, "-").trim();
  if (text === "") return { ok: false, reason: "empty" };

  // Book, then a chapter, then optional ":verses".
  const match = /^(.*?[a-z.])\s*(\d+)?\s*(?:[:.]\s*([\d\s,-]+))?$/i.exec(text);
  if (!match) return { ok: false, reason: "format" };
  const [, bookText, chapterText, verseText] = match;

  const found = findBook(bookText!);
  if (!found) return { ok: false, reason: "book" };
  if ("candidates" in found)
    return { ok: false, reason: "ambiguous", candidates: found.candidates };

  const chapter = chapterText ? Number(chapterText) : 1;
  if (chapter < 1) return { ok: false, reason: "format" };
  if (verseText === undefined) {
    return { ok: true, reference: { book: found.book, chapter, ranges: null } };
  }
  if (!chapterText) return { ok: false, reason: "format" };

  const ranges: VerseRange[] = [];
  for (const part of verseText.split(",")) {
    const bounds = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
    if (!bounds) return { ok: false, reason: "format" };
    const from = Number(bounds[1]);
    const to = bounds[2] ? Number(bounds[2]) : from;
    if (from < 1 || to < from) return { ok: false, reason: "format" };
    ranges.push([from, to]);
  }
  return { ok: true, reference: { book: found.book, chapter, ranges: mergeRanges(ranges) } };
}

/** Sort ranges and join ones that touch or overlap. */
export function mergeRanges(ranges: VerseRange[]): VerseRange[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const merged: VerseRange[] = [];
  for (const [from, to] of sorted) {
    const last = merged[merged.length - 1];
    if (last && from <= last[1] + 1) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged;
}

/** "John 3:16–18", "Psalm 23", "Romans 8:1, 28–30". */
export function formatReference(reference: Reference): string {
  const name = reference.book === 18 ? "Psalm" : BOOKS[reference.book]!;
  if (!reference.ranges) return `${name} ${reference.chapter}`;
  const verses = reference.ranges
    .map(([from, to]) => (from === to ? `${from}` : `${from}\u2013${to}`))
    .join(", ");
  return `${name} ${reference.chapter}:${verses}`;
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** Number of chapters in a book, and of verses in a chapter (0 when out of range). */
export const chapterCount = (bible: Bible, book: number): number => bible.books[book]?.length ?? 0;
export const verseCount = (bible: Bible, book: number, chapter: number): number =>
  bible.books[book]?.[chapter - 1]?.length ?? 0;

/** The verses a reference covers. Verses a translation leaves out are skipped. */
export function versesIn(bible: Bible, reference: Reference): Verse[] {
  const chapter = bible.books[reference.book]?.[reference.chapter - 1];
  if (!chapter) return [];
  const ranges = reference.ranges ?? [[1, chapter.length] as VerseRange];
  const verses: Verse[] = [];
  for (const [from, to] of ranges) {
    for (let number = from; number <= Math.min(to, chapter.length); number++) {
      const text = chapter[number - 1];
      if (text) verses.push({ number, text });
    }
  }
  return verses;
}

/** Group verses into slides: a few verses each, and never a screen full of text. */
export function chunkVerses(verses: Verse[], maxChars = 260, maxVerses = 4): Verse[][] {
  const chunks: Verse[][] = [];
  let current: Verse[] = [];
  let size = 0;
  for (const verse of verses) {
    const wouldOverflow =
      current.length > 0 && (size + verse.text.length > maxChars || current.length >= maxVerses);
    if (wouldOverflow) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(verse);
    size += verse.text.length;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

const SUPERSCRIPT = "\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079";
const superscript = (n: number) => String(n).replace(/\d/g, (d) => SUPERSCRIPT[Number(d)]!);

/** A passage as a service item with scripture slides, or null if there is no text. */
export function passageToItem(bible: Bible, reference: Reference): ServiceItem | null {
  const verses = versesIn(bible, reference);
  if (verses.length === 0) return null;

  const title = formatReference(reference);
  const numbered = verses.length > 1;
  const key = (reference.ranges ?? [["all"]]).map((r) => r.join("-")).join("_");
  const id = `scripture-${bible.id}-${reference.book}-${reference.chapter}-${key}`;

  const slides: Slide[] = chunkVerses(verses).map((chunk, index) => {
    const first = chunk[0]!.number;
    const last = chunk[chunk.length - 1]!.number;
    const span = first === last ? `${first}` : `${first}\u2013${last}`;
    return {
      id: `${id}-${index + 1}`,
      kind: "scripture",
      label: first === last ? `Verse ${first}` : `Verses ${span}`,
      lines: chunk.map((verse) =>
        numbered ? `${superscript(verse.number)} ${verse.text}` : verse.text,
      ),
      attribution: `${formatReference({ ...reference, ranges: [[first, last]] })} \u00b7 ${bible.id}`,
    };
  });

  return { id, title, subtitle: `${bible.name} \u00b7 ${bible.id}`, kind: "scripture", slides };
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

const loaded = new Map<string, Promise<Bible>>();

/** Load one translation from the app's own files (cached after the first time). */
export function loadBible(id: string): Promise<Bible> {
  let promise = loaded.get(id);
  if (!promise) {
    promise = fetch(`/bibles/${encodeURIComponent(id)}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load ${id}`);
        return response.json() as Promise<Bible>;
      })
      .then((bible) => {
        if (!Array.isArray(bible.books) || bible.books.length !== BOOKS.length) {
          throw new Error(`${id} is not a complete Bible`);
        }
        return bible;
      });
    loaded.set(id, promise);
    // A failed load can be tried again later.
    promise.catch(() => loaded.delete(id));
  }
  return promise;
}
