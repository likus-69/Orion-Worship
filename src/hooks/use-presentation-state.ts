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
};

const presentationStateStore = createOPFSStore<PresentationState>({
  name: "presentation-state",
  storageEventKey: "orion-worship:presentation-state:v1",
  fallback: { currentSlideId: DEFAULT_SLIDE_ID },
});

/**
 * Read and write the shared presentation state (the current slide id).
 *
 * - `currentSlideId` — the slide the present window should be showing.
 * - `setCurrentSlideId` — write a new slide id; persists to OPFS and
 *   notifies every listener (including the present window in another tab).
 */
export function usePresentationState() {
  const { value } = useOPFSStoreValue(presentationStateStore);

  const setCurrentSlideId = React.useCallback((id: string) => {
    presentationStateStore.set({ currentSlideId: id });
  }, []);

  return { currentSlideId: value.currentSlideId, setCurrentSlideId };
}
