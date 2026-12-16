import { presentationStateStore } from "@/hooks/use-presentation-state";
import { servicePlanStore } from "@/hooks/use-service-plan";

import { carrySlideId, refreshSongItem } from "./service-plan";
import { songToServiceItem, type Song } from "./song-library";

/**
 * After a song is edited, rebuild its copy in the service plan and keep the
 * on-screen slide where it was.
 */
export function applySongEditToPlan(song: Song): void {
  const fresh = songToServiceItem(song);
  const before = servicePlanStore.getSnapshot().find((item) => item.id === fresh.id);
  if (!before) return;
  servicePlanStore.set((prev) => refreshSongItem(prev, song));
  presentationStateStore.set((prev) => {
    const next = carrySlideId(before, fresh, prev.currentSlideId);
    return next === prev.currentSlideId ? prev : { ...prev, currentSlideId: next };
  });
}
