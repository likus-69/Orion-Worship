import * as React from "react";

import {
  buildSongFromInput,
  isUserSong,
  songLibrary,
  type Song,
  type SongEditorInput,
} from "@/lib/song-library";
import { applySongEditToPlan } from "@/lib/apply-song-edit";
import { createOPFSStore, useOPFSStoreValue } from "@/lib/opfs-store";

// ---------------------------------------------------------------------------
// Shared external store backed by OPFS
// ---------------------------------------------------------------------------
//
// useSongLibrary() is called from multiple components (LeftPanel,
// SongLibraryDialog, and the /library/songs route). They all share a single
// module-level store so mutations are visible instantly across every hook
// instance.
//
// Persistence uses the Origin Private File System (OPFS) — see
// src/lib/opfs-storage.ts — so user songs survive as real files with a large
// quota, not just localStorage. The store loads asynchronously on first
// access and writes on every mutation.

const userSongsStore = createOPFSStore<Song[]>({
  name: "user-songs",
  storageEventKey: "orion-worship:user-songs:v1",
  fallback: [],
});

/**
 * React binding over the Song Library. Merges the read-only seed catalogue
 * with user-created songs from a shared OPFS-backed store.
 *
 * SSR-safe: returns the seed catalogue on the server, hydrates from OPFS on
 * the client.
 */
export function useSongLibrary() {
  const { value: userSongs } = useOPFSStoreValue(userSongsStore);

  const songs = React.useMemo<Song[]>(() => {
    if (userSongs.length === 0) return songLibrary;
    return [...songLibrary, ...userSongs];
  }, [userSongs]);

  const addUserSong = React.useCallback((input: SongEditorInput): Song => {
    const song = buildSongFromInput(input);
    userSongsStore.set((prev) => (prev.some((s) => s.id === song.id) ? prev : [...prev, song]));
    return song;
  }, []);

  const updateUserSong = React.useCallback((id: string, input: SongEditorInput) => {
    const updated = buildSongFromInput(input, id);
    userSongsStore.set((prev) => prev.map((s) => (s.id === id ? updated : s)));
    // The service plan keeps its own copy of each song's slides, so refresh it.
    void applySongEditToPlan(updated);
  }, []);

  const deleteUserSong = React.useCallback((id: string) => {
    userSongsStore.set((prev) => prev.filter((s) => s.id !== id));
  }, []);

  /** Replace the entire user-song list (used by import). */
  const replaceUserSongs = React.useCallback((next: Song[]) => {
    userSongsStore.set(next);
  }, []);

  return {
    songs,
    userSongs,
    isUserSong,
    addUserSong,
    updateUserSong,
    deleteUserSong,
    replaceUserSongs,
  };
}
