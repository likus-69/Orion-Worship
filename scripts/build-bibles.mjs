// Builds the Bible files in public/bibles/ from the free scrollmapper/bible_databases
// collection (MIT-licensed collection; the texts below are public domain).
//
//   node scripts/build-bibles.mjs [folder-with-downloaded-json]
//
// With no argument the files are downloaded from GitHub. The result is committed,
// so the desktop installer never needs the internet to include the Bibles.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const VERSIONS = [
  {
    id: "KJV",
    name: "King James Version",
    license: "Public domain (outside the UK, where the Crown holds a letters patent).",
  },
  { id: "ASV", name: "American Standard Version (1901)", license: "Public domain." },
  {
    id: "BSB",
    name: "Berean Standard Bible",
    license: "Public domain (dedicated 2023 by Bible Hub / Berean Bible).",
  },
  {
    id: "NHEB",
    name: "New Heart English Bible",
    license: "Public domain (based on the World English Bible).",
  },
];
const SOURCE = "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json";
const out = path.join(import.meta.dirname, "..", "public", "bibles");
const local = process.argv[2];

await mkdir(out, { recursive: true });
for (const version of VERSIONS) {
  const text = local
    ? await readFile(path.join(local, `${version.id}.json`), "utf8")
    : await (await fetch(`${SOURCE}/${version.id}.json`)).text();
  const source = JSON.parse(text);
  if (source.books.length !== 66) throw new Error(`${version.id}: expected 66 books`);
  // books[book][chapter][verse-1] = text ("" for verses a translation leaves out)
  const books = source.books.map((book) =>
    book.chapters.map((chapter) => {
      const verses = [];
      for (const verse of chapter.verses)
        verses[verse.verse - 1] = verse.text.replace(/\s+/g, " ").trim();
      return Array.from(verses, (v) => v ?? "");
    }),
  );
  await writeFile(
    path.join(out, `${version.id}.json`),
    JSON.stringify({ id: version.id, name: version.name, license: version.license, books }),
  );
  console.log(`${version.id}: ${books.flat(2).length} verses`);
}
