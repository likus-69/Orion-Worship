import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Plus } from "lucide-react";

import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/ui/dialog";
import { cn } from "@/lib/utils";
import {
  BIBLE_VERSIONS,
  BOOKS,
  OLD_TESTAMENT_BOOKS,
  chapterCount,
  chunkVerses,
  formatReference,
  loadBible,
  parseReference,
  passageToItem,
  verseCount,
  versesIn,
  type Bible,
  type VerseRange,
} from "@/lib/bible";
import type { ServiceItem } from "@/lib/service-tab";

const VERSION_KEY = "orion-worship:bible-version";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddItem: (item: ServiceItem) => void;
};

function savedVersion(): string {
  try {
    const id = window.localStorage.getItem(VERSION_KEY);
    if (id && BIBLE_VERSIONS.some((v) => v.id === id)) return id;
  } catch {
    // no saved choice
  }
  return BIBLE_VERSIONS[0].id;
}

const inRanges = (ranges: VerseRange[] | null, n: number) =>
  ranges !== null && ranges.some(([from, to]) => n >= from && n <= to);

/** Find a Bible passage and add it to the service as slides. */
export function ScriptureDialog({ open, onOpenChange, onAddItem }: Props) {
  const [versionId, setVersionId] = useState(savedVersion);
  const [bible, setBible] = useState<Bible | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [book, setBook] = useState(42); // John
  const [chapter, setChapter] = useState(3);
  const [ranges, setRanges] = useState<VerseRange[] | null>(null);
  const [text, setText] = useState("John 3");
  const [hint, setHint] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<number | null>(null);
  const bookRefs = useRef(new Map<number, HTMLButtonElement>());

  // Load the chosen translation from the app's own files.
  useEffect(() => {
    if (!open) return;
    let current = true;
    setBible(null);
    setLoadError(false);
    loadBible(versionId).then(
      (loaded) => current && setBible(loaded),
      () => current && setLoadError(true),
    );
    return () => {
      current = false;
    };
  }, [open, versionId]);

  // Keep the chosen book in view in the book list.
  useEffect(() => {
    if (open) bookRefs.current.get(book)?.scrollIntoView({ block: "nearest" });
  }, [open, book]);

  const chapters = bible ? chapterCount(bible, book) : 0;
  const reference = useMemo(() => ({ book, chapter, ranges }), [book, chapter, ranges]);
  const verses = useMemo(
    () => (bible ? versesIn(bible, { book, chapter, ranges: null }) : []),
    [bible, book, chapter],
  );
  const picked = useMemo(() => (bible ? versesIn(bible, reference) : []), [bible, reference]);
  const slideCount = chunkVerses(picked).length;

  const show = (next: { book: number; chapter: number; ranges: VerseRange[] | null }) => {
    setBook(next.book);
    setChapter(next.chapter);
    setRanges(next.ranges);
    setAnchor(null);
    setText(formatReference(next));
    setHint(null);
  };

  const onType = (value: string) => {
    setText(value);
    const result = parseReference(value);
    if (!result.ok) {
      setHint(
        result.reason === "empty"
          ? null
          : result.reason === "ambiguous"
            ? `Did you mean ${result
                .candidates!.slice(0, 4)
                .map((i) => BOOKS[i])
                .join(", ")}?`
            : result.reason === "book"
              ? "No book with that name. Try John 3:16\u201318"
              : "Try a form like John 3:16\u201318 or Psalm 23",
      );
      return;
    }
    const next = result.reference;
    if (bible) {
      const max = chapterCount(bible, next.book);
      if (next.chapter > max) {
        setHint(`${BOOKS[next.book]} has ${max} chapter${max === 1 ? "" : "s"}`);
        return;
      }
    }
    setBook(next.book);
    setChapter(next.chapter);
    setRanges(next.ranges);
    setAnchor(null);
    setHint(null);
  };

  // Click a verse to pick it, then another to extend to a range. Clicking the
  // only picked verse again clears the choice (the whole chapter).
  const clickVerse = (n: number, shift: boolean) => {
    const only = ranges && ranges.length === 1 ? ranges[0]! : null;
    let next: VerseRange[] | null;
    let nextAnchor: number | null = null;
    if (anchor !== null && n !== anchor) {
      next = [[Math.min(anchor, n), Math.max(anchor, n)]];
    } else if (shift && only) {
      next = [[Math.min(only[0], n), Math.max(only[1], n)]];
    } else if (only && only[0] === n && only[1] === n) {
      next = null;
    } else {
      next = [[n, n]];
      nextAnchor = n;
    }
    setAnchor(nextAnchor);
    setRanges(next);
    setText(formatReference({ book, chapter, ranges: next }));
    setHint(null);
  };

  const canAdd = bible !== null && picked.length > 0;
  const add = () => {
    if (!bible) return;
    const item = passageToItem(bible, reference);
    if (!item) return;
    onAddItem(item);
    onOpenChange(false);
  };

  const chooseVersion = (id: string) => {
    setVersionId(id);
    try {
      window.localStorage.setItem(VERSION_KEY, id);
    } catch {
      // not remembered
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl gap-0 p-0">
        <DialogHeader className="border-b border-hairline px-5 py-4 text-left">
          <div className="flex items-center gap-2">
            <BookOpen className="size-4 text-beam" />
            <DialogTitle className="text-base font-medium">Scripture</DialogTitle>
          </div>
          <DialogDescription className="text-[12px]">
            Type a reference such as <span className="font-medium">John 3:16-18</span> or{" "}
            <span className="font-medium">Psalm 23</span>, or pick a book, chapter and verses.
          </DialogDescription>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              id="scripture-reference"
              aria-label="Reference"
              autoFocus
              value={text}
              onChange={(event) => onType(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && canAdd) add();
              }}
              placeholder="e.g. John 3:16-18"
              className="h-9 min-w-48 flex-1 rounded-md border border-hairline bg-background px-3 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-beam/50"
            />
            <select
              aria-label="Bible version"
              value={versionId}
              onChange={(event) => chooseVersion(event.target.value)}
              className="h-9 rounded-md border border-hairline bg-background px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-beam/50"
            >
              {BIBLE_VERSIONS.map((version) => (
                <option key={version.id} value={version.id}>
                  {version.id} — {version.name}
                </option>
              ))}
            </select>
          </div>
          <p className="h-4 text-[11.5px] text-destructive" role="status">
            {hint}
          </p>
        </DialogHeader>

        <div className="flex h-[52vh] min-h-0">
          {/* Books and chapters */}
          <div className="flex w-64 shrink-0 flex-col border-r border-hairline">
            <ul aria-label="Books" className="min-h-0 flex-1 overflow-y-auto p-1.5 scroll-slim">
              {BOOKS.map((name, index) => (
                <li key={name}>
                  {(index === 0 || index === OLD_TESTAMENT_BOOKS) && (
                    <p className="eyebrow px-2 pb-1 pt-2">
                      {index === 0 ? "Old Testament" : "New Testament"}
                    </p>
                  )}
                  <button
                    ref={(node) => {
                      if (node) bookRefs.current.set(index, node);
                    }}
                    onClick={() => show({ book: index, chapter: 1, ranges: null })}
                    className={cn(
                      "w-full rounded px-2 py-1 text-left text-[12px] transition-colors",
                      index === book
                        ? "bg-beam/15 ring-1 ring-inset ring-beam/40"
                        : "text-foreground/80 hover:bg-panel-raised/70",
                    )}
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
            <div className="max-h-32 overflow-y-auto border-t border-hairline p-2 scroll-slim">
              <div role="group" aria-label="Chapters" className="flex flex-wrap gap-1">
                {Array.from({ length: chapters }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    onClick={() => show({ book, chapter: n, ranges: null })}
                    className={cn(
                      "h-6 min-w-7 rounded px-1 text-[11px] tabular-nums transition-colors",
                      n === chapter
                        ? "bg-beam text-beam-foreground"
                        : "bg-panel-raised text-foreground/80 hover:bg-panel-raised/60",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Verses */}
          <div className="min-w-0 flex-1 overflow-y-auto p-3 scroll-slim">
            {loadError ? (
              <p className="p-4 text-[12.5px] text-destructive">
                This Bible could not be loaded. Choose another version.
              </p>
            ) : !bible ? (
              <p className="p-4 text-[12.5px] text-muted-foreground">Loading…</p>
            ) : verses.length === 0 ? (
              <p className="p-4 text-[12.5px] text-muted-foreground">
                {BOOKS[book]} {chapter} has no text in this version.
              </p>
            ) : (
              <ol aria-label="Verses" className="space-y-0.5">
                {verses.map((verse) => {
                  const selected = inRanges(ranges, verse.number);
                  return (
                    <li key={verse.number}>
                      <button
                        onClick={(event) => clickVerse(verse.number, event.shiftKey)}
                        aria-pressed={selected}
                        className={cn(
                          "flex w-full gap-2 rounded px-2 py-1 text-left text-[13px] leading-snug transition-colors",
                          selected
                            ? "bg-beam/15 ring-1 ring-inset ring-beam/40"
                            : "hover:bg-panel-raised/70",
                        )}
                      >
                        <span className="w-6 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                          {verse.number}
                        </span>
                        <span className="min-w-0 flex-1">{verse.text}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 border-t border-hairline px-5 py-3">
          <div className="min-w-0 flex-1 text-[12px] text-muted-foreground">
            {bible && picked.length > 0 ? (
              <>
                <span className="font-medium text-foreground">{formatReference(reference)}</span>
                {" \u00b7 "}
                {versionId} {" \u00b7 "}
                {picked.length} verse{picked.length === 1 ? "" : "s"} {" \u00b7 "}
                {slideCount} slide{slideCount === 1 ? "" : "s"}
              </>
            ) : (
              "Choose a passage"
            )}
            <span className="hidden sm:inline">
              {" "}
              — click a verse to pick it, then another to extend.
            </span>
          </div>
          {bible && (
            <span className="hidden text-[10.5px] text-muted-foreground md:inline">
              {bible.license}
            </span>
          )}
          <Button size="sm" className="gap-1.5" disabled={!canAdd} onClick={add}>
            <Plus className="size-3.5" />
            Add to service
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
