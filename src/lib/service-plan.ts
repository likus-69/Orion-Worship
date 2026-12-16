// Pure operations on the service plan (the ordered list of service items).
import { songToServiceItem, type Song } from "./song-library";
import type { ServiceItem } from "./service-tab";

/** Stored as the current slide when nothing is meant to be on screen. */
export const NO_SLIDE = "";

/**
 * Position of the on-screen slide, or -1 when nothing is. An id that is no
 * longer in the plan falls back to the first slide.
 */
export function onScreenIndex(slides: Array<{ id: string }>, currentSlideId: string): number {
  if (currentSlideId === NO_SLIDE) return -1;
  return Math.max(
    0,
    slides.findIndex((slide) => slide.id === currentSlideId),
  );
}

/** Move an item one place up (-1) or down (1). Returns the list unchanged at either end. */
export function moveItem(items: ServiceItem[], id: string, delta: -1 | 1): ServiceItem[] {
  const from = items.findIndex((item) => item.id === id);
  const to = from + delta;
  if (from === -1 || to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

export function removeItem(items: ServiceItem[], id: string): ServiceItem[] {
  return items.filter((item) => item.id !== id);
}

/** Put a removed item back where it was, unless it has been added again since. */
export function restoreItem(items: ServiceItem[], item: ServiceItem, index: number): ServiceItem[] {
  if (items.some((existing) => existing.id === item.id)) return items;
  return [...items.slice(0, index), item, ...items.slice(index)];
}

/**
 * The item that should take over when `id` is removed: the next one with
 * slides, otherwise the nearest earlier one.
 */
export function neighbourOf(items: ServiceItem[], id: string): ServiceItem | undefined {
  const at = items.findIndex((item) => item.id === id);
  if (at === -1) return undefined;
  const hasSlides = (item: ServiceItem) => item.slides.length > 0;
  return items.slice(at + 1).find(hasSlides) ?? items.slice(0, at).reverse().find(hasSlides);
}

/**
 * Replace the plan's copy of an edited song with a fresh one built from the
 * library. Returns the same list when the song isn't in the plan.
 */
export function refreshSongItem(items: ServiceItem[], song: Song): ServiceItem[] {
  const fresh = songToServiceItem(song);
  if (!items.some((item) => item.id === fresh.id)) return items;
  return items.map((item) => (item.id === fresh.id ? fresh : item));
}

/**
 * Which slide of the rebuilt item should stay on screen. Keeps the same slide
 * when it still exists, otherwise the one in the same position (or the last),
 * so editing a song never makes the output jump to another item.
 */
export function carrySlideId(before: ServiceItem, after: ServiceItem, slideId: string): string {
  const at = before.slides.findIndex((slide) => slide.id === slideId);
  if (at === -1 || after.slides.some((slide) => slide.id === slideId)) return slideId;
  const kept = after.slides[Math.min(at, after.slides.length - 1)];
  return kept ? kept.id : NO_SLIDE;
}
