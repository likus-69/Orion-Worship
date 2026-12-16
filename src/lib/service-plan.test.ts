import { describe, expect, it } from "vitest";

import {
  carrySlideId,
  moveItem,
  neighbourOf,
  NO_SLIDE,
  onScreenIndex,
  refreshSongItem,
  removeItem,
  restoreItem,
} from "./service-plan";
import { songToServiceItem, type Song } from "./song-library";
import type { ServiceItem } from "./service-tab";

const item = (id: string): ServiceItem => ({
  id,
  title: id,
  subtitle: "",
  kind: "moment",
  slides: [{ id: `${id}-1`, kind: "title", label: "Title", lines: [id] }],
});

const plan = [item("a"), item("b"), item("c")];
const ids = (items: ServiceItem[]) => items.map((i) => i.id).join("");

describe("service plan operations", () => {
  it("moves an item up and down", () => {
    expect(ids(moveItem(plan, "b", -1))).toBe("bac");
    expect(ids(moveItem(plan, "b", 1))).toBe("acb");
  });

  it("does nothing past either end or for an unknown id", () => {
    expect(moveItem(plan, "a", -1)).toBe(plan);
    expect(moveItem(plan, "c", 1)).toBe(plan);
    expect(moveItem(plan, "x", 1)).toBe(plan);
  });

  it("removes an item and restores it to the same place", () => {
    const removed = removeItem(plan, "b");
    expect(ids(removed)).toBe("ac");
    expect(ids(restoreItem(removed, plan[1]!, 1))).toBe("abc");
  });

  it("does not restore an item that is already back", () => {
    expect(restoreItem(plan, plan[1]!, 0)).toBe(plan);
  });

  it("finds the on-screen slide, or none", () => {
    const slides = plan.flatMap((i) => i.slides);
    expect(onScreenIndex(slides, "b-1")).toBe(1);
    expect(onScreenIndex(slides, "gone")).toBe(0);
    expect(onScreenIndex(slides, NO_SLIDE)).toBe(-1);
  });

  it("picks the next item, or the previous one at the end", () => {
    expect(neighbourOf(plan, "b")?.id).toBe("c");
    expect(neighbourOf(plan, "c")?.id).toBe("b");
    expect(neighbourOf([item("a")], "a")).toBeUndefined();
  });
});

describe("refreshSongItem / carrySlideId", () => {
  const song = {
    id: "user-x",
    title: "New title",
    author: "A",
    key: "G",
    category: "worship",
    tags: [],
    sections: [
      { id: "v1", kind: "verse", label: "Verse 1", lines: ["new one"] },
      { id: "c1", kind: "chorus", label: "Chorus", lines: ["new chorus"] },
    ],
  } as unknown as Song;
  const old = songToServiceItem({
    ...song,
    title: "Old",
    sections: [
      { id: "v1", kind: "verse", label: "Verse 1", lines: ["old"] },
      { id: "v2", kind: "verse", label: "Verse 2", lines: ["old 2"] },
      { id: "c1", kind: "chorus", label: "Chorus", lines: ["old c"] },
    ],
  } as unknown as Song);
  const fresh = songToServiceItem(song);

  it("replaces only that song's item", () => {
    const other = { ...old, id: "other" };
    const out = refreshSongItem([other, old], song);
    expect(out[0]).toBe(other);
    expect(out[1]!.title).toBe("New title");
    expect(out[1]!.slides[0]!.lines).toEqual(["new one"]);
  });
  it("leaves the plan alone when the song isn't in it", () => {
    const list = [{ ...old, id: "other" }];
    expect(refreshSongItem(list, song)).toBe(list);
  });
  it("keeps the same slide when it still exists", () => {
    expect(carrySlideId(old, fresh, "user-x-c1")).toBe("user-x-c1");
  });
  it("moves to the same position when the slide was removed", () => {
    expect(carrySlideId(old, fresh, "user-x-v2")).toBe("user-x-c1");
  });
  it("ignores slides from other items", () => {
    expect(carrySlideId(old, fresh, "elsewhere-1")).toBe("elsewhere-1");
  });
});
