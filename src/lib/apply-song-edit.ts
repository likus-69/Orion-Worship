import { presentationStateStore } from "@/hooks/use-presentation-state";
import { planStoreFor, serviceIndexStore } from "@/hooks/use-service-plan";

import { carrySlideId, refreshSongItem } from "./service-plan";
import { resolveIndex } from "./services";
import { songToServiceItem, type Song } from "./song-library";

/**
 * After a song is edited, rebuild its copy in every service that uses it, and
 * keep the on-screen slide where it was.
 */
export async function applySongEditToPlan(song: Song): Promise<void> {
  const fresh = songToServiceItem(song);
  const index = resolveIndex(await serviceIndexStore.ensureLoaded());

  for (const service of index.services) {
    const store = planStoreFor(service.id);
    const before = (await store.ensureLoaded()).find((item) => item.id === fresh.id);
    if (!before) continue;
    store.set((prev) => refreshSongItem(prev, song));
    // Only the active service is on screen.
    if (service.id !== index.activeId) continue;
    presentationStateStore.set((prev) => {
      const next = carrySlideId(before, fresh, prev.currentSlideId);
      return next === prev.currentSlideId ? prev : { ...prev, currentSlideId: next };
    });
  }
}
