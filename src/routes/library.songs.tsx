import { createFileRoute, Link } from "@tanstack/react-router";
import { useDeferredValue, useMemo, useState } from "react";
import { ArrowLeft, Music2, Pencil, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/ui/button";
import { cn } from "@/lib/utils";
import {
  collectSongKeys,
  isUserSong,
  searchSongs,
  songCategories,
  songSlideCount,
  type Song,
  type SongCategory,
  type SongEditorInput,
} from "@/lib/song-library";
import { useSongLibrary } from "@/hooks/use-song-library";
import { StorageBanner } from "@/components/storage-banner";
import { SongEditorDialog } from "@/components/SongEditorDialog";

const title = "Song Library — Orion Worship";
const description =
  "Browse, search, and manage the worship song catalogue. Create, edit, and delete your own songs; preview the lyrics and slide structure.";

export const Route = createFileRoute("/library/songs")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  component: SongLibraryRoute,
});

function SongLibraryRoute() {
  const { songs, userSongs, addUserSong, updateUserSong, deleteUserSong } = useSongLibrary();

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SongCategory | null>(null);
  const [songKey, setSongKey] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ mode: "create" } | { mode: "edit"; song: Song } | null>(
    null,
  );

  const deferredQuery = useDeferredValue(query);
  const allKeys = useMemo(() => collectSongKeys(songs), [songs]);
  const results = useMemo(
    () => searchSongs({ query: deferredQuery, category, songKey }, songs),
    [deferredQuery, category, songKey, songs],
  );

  const selected = useMemo<Song | undefined>(() => {
    if (!selectedId) return results[0];
    return results.find((s) => s.id === selectedId) ?? results[0];
  }, [results, selectedId]);

  const hasActiveFilters = Boolean(category || songKey || deferredQuery.trim());
  const clearFilters = () => {
    setCategory(null);
    setSongKey(null);
    setQuery("");
  };

  const handleEditorSave = (input: SongEditorInput, id?: string) => {
    if (id) {
      updateUserSong(id, input);
      toast.success(`Updated "${input.title}"`);
    } else {
      const song = addUserSong(input);
      toast.success(`Created "${input.title}"`);
      setSelectedId(song.id);
    }
    setEditor(null);
  };

  const handleDelete = (song: Song) => {
    if (!isUserSong(song)) return;
    const ok = window.confirm(`Delete "${song.title}"? This cannot be undone.`);
    if (!ok) return;
    deleteUserSong(song.id);
    if (selectedId === song.id) setSelectedId(null);
    toast.success(`Deleted "${song.title}"`);
  };

  return (
    <div className="flex h-screen flex-col bg-background">
      <StorageBanner />
      {/* Header */}
      <header className="flex shrink-0 items-center gap-2 border-b border-hairline bg-panel px-3 py-2.5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-panel-raised/60 hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          <span className="hidden sm:inline">Workspace</span>
        </Link>
        <div className="mx-1 h-5 w-px bg-hairline" />
        <div className="flex items-center gap-2">
          <Music2 className="size-4 text-beam" />
          <h1 className="text-[14px] font-semibold tracking-tight">Song Library</h1>
          <span className="rounded bg-panel-raised px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
            {songs.length}
            {userSongs.length > 0 && ` · ${userSongs.length} yours`}
          </span>
        </div>
        <div className="ml-auto">
          <Button size="sm" variant="outline" onClick={() => setEditor({ mode: "create" })}>
            <Plus className="size-3.5" />
            New song
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Left column: search + results */}
        <div className="flex w-[42%] min-w-[280px] flex-col border-r border-hairline">
          <div className="space-y-2 border-b border-hairline p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title, author, or lyrics…"
                className="w-full rounded-md bg-background/60 py-2 pl-8 pr-3 text-[13px] outline-none ring-1 ring-hairline placeholder:text-muted-foreground focus:ring-beam/50"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <FilterChip active={!category} onClick={() => setCategory(null)} label="All" />
              {songCategories.map((cat) => (
                <FilterChip
                  key={cat.value}
                  active={category === cat.value}
                  onClick={() => setCategory((p) => (p === cat.value ? null : cat.value))}
                  label={cat.label}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="eyebrow shrink-0 pr-1">Key</span>
              <FilterChip active={!songKey} onClick={() => setSongKey(null)} label="Any" />
              {allKeys.map((key) => (
                <FilterChip
                  key={key}
                  active={songKey === key}
                  onClick={() => setSongKey((p) => (p === key ? null : key))}
                  label={key}
                />
              ))}
            </div>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" /> Clear filters
              </button>
            )}
          </div>

          <ul className="min-h-0 flex-1 overflow-y-auto scroll-slim">
            {results.map((song) => {
              const isActive = selected?.id === song.id;
              const editable = isUserSong(song);
              return (
                <li key={song.id}>
                  <button
                    onClick={() => setSelectedId(song.id)}
                    className={cn(
                      "flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors",
                      isActive
                        ? "bg-beam/12 ring-1 ring-inset ring-beam/40"
                        : "hover:bg-panel-raised/60",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="block truncate text-[13px] font-medium">{song.title}</span>
                        {editable && (
                          <span className="shrink-0 rounded bg-beam/12 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-beam/90 ring-1 ring-beam/30">
                            Yours
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {song.author}
                      </span>
                    </span>
                    <span className="shrink-0 rounded bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground ring-1 ring-hairline">
                      {song.key}
                    </span>
                    <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                      {songSlideCount(song)} slides
                    </span>
                  </button>
                </li>
              );
            })}
            {results.length === 0 && (
              <li className="px-3 py-6 text-center text-[12px] text-muted-foreground">
                No songs match your search.
                <div className="mt-3">
                  <Button size="sm" variant="outline" onClick={() => setEditor({ mode: "create" })}>
                    <Plus className="size-3.5" />
                    Create a new song
                  </Button>
                </div>
              </li>
            )}
          </ul>
        </div>

        {/* Right column: detail */}
        <div className="flex min-w-0 flex-1 flex-col bg-panel/40">
          {selected ? (
            <SongDetailPanel
              song={selected}
              editable={isUserSong(selected)}
              onEdit={() => setEditor({ mode: "edit", song: selected })}
              onDelete={() => handleDelete(selected)}
            />
          ) : (
            <div className="grid flex-1 place-items-center text-[12px] text-muted-foreground">
              Select a song to preview its lyrics.
            </div>
          )}
        </div>
      </div>

      <SongEditorDialog
        open={editor !== null}
        onOpenChange={(next) => !next && setEditor(null)}
        song={editor?.mode === "edit" ? editor.song : null}
        onSave={handleEditorSave}
      />
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-full px-2.5 py-0.5 text-[11px] transition-colors ring-1",
        active
          ? "bg-beam/15 text-beam ring-beam/40"
          : "bg-background/40 text-muted-foreground ring-hairline hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}

function SongDetailPanel({
  song,
  editable,
  onEdit,
  onDelete,
}: {
  song: Song;
  editable: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <>
      <div className="flex items-start gap-3 border-b border-hairline p-4">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[16px] font-semibold text-foreground">{song.title}</h2>
          <p className="truncate text-[12px] text-muted-foreground">{song.author}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground ring-1 ring-hairline">
              Key {song.key}
            </span>
            <span className="rounded bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground ring-1 ring-hairline">
              {song.bpm ? `${song.bpm} BPM` : "BPM —"}
            </span>
            <span className="rounded bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground ring-1 ring-hairline">
              {song.category}
            </span>
            {song.ccli && (
              <span className="rounded bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground ring-1 ring-hairline">
                CCLI {song.ccli}
              </span>
            )}
          </div>
        </div>
        {editable && (
          <div className="flex shrink-0 flex-col gap-1.5">
            <Button onClick={onEdit} size="sm" variant="outline" className="h-7 text-[12px]">
              <Pencil className="size-3" />
              Edit
            </Button>
            <Button
              onClick={onDelete}
              size="sm"
              variant="ghost"
              className="h-7 text-[12px] text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              Delete
            </Button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 scroll-slim">
        <p className="eyebrow mb-3">Slide preview · {song.sections.length} slides</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {song.sections.map((section, index) => (
            <div key={section.id} className="overflow-hidden rounded-lg ring-1 ring-hairline">
              <div className="aspect-video w-full bg-paper px-4 py-3 text-paper-ink">
                <p className="text-[9px] font-medium tracking-[0.2em] uppercase text-paper-ink/45">
                  {song.title} · {section.label}
                </p>
                <div className="mt-2 space-y-0.5">
                  {section.lines.map((line, i) => (
                    <p key={i} className="font-serif text-[12px] leading-tight text-balance">
                      {line}
                    </p>
                  ))}
                </div>
                {song.copyright && (
                  <p className="mt-2 text-[8px] text-paper-ink/45">{song.copyright}</p>
                )}
              </div>
              <div className="flex items-center justify-between bg-panel-raised/70 px-2 py-1">
                <span className="truncate text-[11px]">{section.label}</span>
                <span className="text-[10px] text-muted-foreground">{index + 1}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
