import * as React from "react";

import { serviceItems } from "@/lib/service-data";
import { createOPFSStore, useOPFSStoreValue } from "@/lib/opfs-store";

// Shared presentation state — the single piece of state that needs to cross
// window boundaries.
//
// The operator window (at `/`) writes `currentSlideId` here every time the
// operator navigates. The standalone present window (at `/present`) reads it
// and renders the matching slide full-screen. Because both windows share the
// same OPFS-backed store, navigation in the operator window is reflected in
// the present window instantly (via the storage event for the localStorage
// fallback path, and on the next read for OPFS).
//
// This is what lets a church run the workspace on the operator's laptop and
// `/present` on a second monitor or projector, with both staying in sync.

const DEFAULT_SLIDE_ID = serviceItems[1]?.slides[0]?.id ?? serviceItems[0]!.slides[0]!.id;

export type PresentationState = {
  currentSlideId: string;
  /** False while the output is blacked out. */
  live: boolean;
  /** The chosen slide background (a media item id), or none. Missing in older saved state. */
  backgroundId?: string | null;
};

export const presentationStateStore = createOPFSStore<PresentationState>({
  name: "presentation-state",
  storageEventKey: "orion-worship:presentation-state:v1",
  fallback: { currentSlideId: DEFAULT_SLIDE_ID, live: true },
});

/**
 * Read and write the shared presentation state.
 *
 * - `currentSlideId` — the slide the present window should be showing.
 * - `live` — false while the operator has blacked out the output.
 * - `backgroundId` — the media item behind every slide, or null for each slide's own look.
 * - `hydrated` — false until the saved state has been loaded.
 */
export function usePresentationState() {
  const { value, hydrated } = useOPFSStoreValue(presentationStateStore);

  const setCurrentSlideId = React.useCallback((id: string) => {
    presentationStateStore.set((prev) => ({ ...prev, currentSlideId: id }));
  }, []);

  const toggleLive = React.useCallback(() => {
    // `live` is missing from state saved by earlier versions; treat it as true.
    presentationStateStore.set((prev) => ({ ...prev, live: prev.live === false }));
  }, []);

  const setBackgroundId = React.useCallback((id: string | null) => {
    presentationStateStore.set((prev) => ({ ...prev, backgroundId: id }));
  }, []);

  return {
    currentSlideId: value.currentSlideId,
    backgroundId: value.backgroundId ?? null,
    setBackgroundId,
    live: value.live !== false,
    hydrated,
    setCurrentSlideId,
    toggleLive,
  };
}
