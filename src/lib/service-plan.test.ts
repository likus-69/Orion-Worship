import { describe, expect, it } from "vitest";

import {
  moveItem,
  neighbourOf,
  NO_SLIDE,
  onScreenIndex,
  removeItem,
  restoreItem,
} from "./service-plan";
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
