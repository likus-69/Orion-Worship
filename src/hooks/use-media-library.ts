import * as React from "react";

import { mediaItems, type MediaItem } from "@/lib/service-data";
import { createOPFSStore, useOPFSStoreValue } from "@/lib/opfs-store";

// Shared external store for user-added media items, backed by OPFS.
// Mirrors the pattern used by useSongLibrary. The seed `mediaItems` are
// always present; user-added items are appended and persisted to OPFS.

const USER_ID_PREFIX = "umd-";

const userMediaStore = createOPFSStore<MediaItem[]>({
  name: "user-media",
  storageEventKey: "orion-worship:user-media:v1",
  fallback: [],
});

export type NewMediaInput = {
  name: string;
  type: string;
  tone: string;
};

export function useMediaLibrary() {
  const { value: userMedia } = useOPFSStoreValue(userMediaStore);

  const media = React.useMemo<MediaItem[]>(() => [...mediaItems, ...userMedia], [userMedia]);

  const addMedia = React.useCallback((input: NewMediaInput): MediaItem => {
    const item: MediaItem = {
      id: `${USER_ID_PREFIX}${Date.now().toString(36)}`,
      name: input.name,
      type: input.type,
      tone: input.tone,
    };
    userMediaStore.set((prev) => [...prev, item]);
    return item;
  }, []);

  const deleteMedia = React.useCallback((id: string) => {
    if (!id.startsWith(USER_ID_PREFIX)) return; // can't delete seed items
    userMediaStore.set((prev) => prev.filter((m) => m.id !== id));
  }, []);

  return { media, userMedia, addMedia, deleteMedia };
}
