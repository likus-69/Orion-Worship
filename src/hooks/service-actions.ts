import { deleteJSON } from "@/lib/opfs-storage";
import { NO_SLIDE } from "@/lib/service-plan";
import type { ServiceItem } from "@/lib/service-data";
import {
  addService,
  cleanName,
  createServiceMeta,
  removeService,
  renameService,
  resolveIndex,
  setActiveService,
  planStoreName,
  uniqueName,
} from "@/lib/services";

import { presentationStateStore } from "./use-presentation-state";
import { dropPlanStore, planStoreFor, serviceIndexStore } from "./use-service-plan";

// Changes to the list of services. They are plain functions (not hooks) so they
// can be called from event handlers, and they keep the output consistent: the
// slide on screen always belongs to the active service.

async function currentIndex() {
  return resolveIndex(await serviceIndexStore.ensureLoaded());
}

/** Point the output at the first slide of a service (or nothing if it is empty). */
async function showFirstSlideOf(id: string): Promise<void> {
  const items = await planStoreFor(id).ensureLoaded();
  const first = items.find((item) => item.slides.length > 0)?.slides[0]?.id ?? NO_SLIDE;
  presentationStateStore.set((prev) => ({ ...prev, currentSlideId: first }));
}

export async function switchService(id: string): Promise<void> {
  const index = await currentIndex();
  if (index.activeId === id || !index.services.some((s) => s.id === id)) return;
  await showFirstSlideOf(id);
  serviceIndexStore.set((prev) => setActiveService(prev, id));
}

/** Make a new service (empty, or starting from a copy of `plan`) and switch to it. */
export async function createService(
  name: string,
  plan: readonly ServiceItem[] = [],
): Promise<{ id: string; name: string } | null> {
  const cleaned = cleanName(name);
  if (!cleaned) return null;
  const index = await currentIndex();
  const meta = createServiceMeta(uniqueName(cleaned, index.services), index.services);
  // The plan is saved first, so the list never points at a service with no plan.
  const store = planStoreFor(meta.id);
  await store.ensureLoaded();
  store.set([...plan]);
  await showFirstSlideOf(meta.id);
  serviceIndexStore.set((prev) => addService(prev, meta));
  return { id: meta.id, name: meta.name };
}

export async function renameActiveService(name: string): Promise<string | null> {
  const cleaned = cleanName(name);
  if (!cleaned) return null;
  const index = await currentIndex();
  const others = index.services.filter((s) => s.id !== index.activeId);
  const finalName = uniqueName(cleaned, others);
  serviceIndexStore.set((prev) => renameService(prev, index.activeId, finalName));
  return finalName;
}

/** Delete a service and its plan. Returns false if it was the last one. */
export async function deleteService(id: string): Promise<boolean> {
  const index = await currentIndex();
  const next = removeService(index, id);
  if (!next) return false;
  if (next.activeId !== index.activeId) await showFirstSlideOf(next.activeId);
  serviceIndexStore.set(() => next);
  dropPlanStore(id);
  await deleteJSON(planStoreName(id));
  return true;
}
