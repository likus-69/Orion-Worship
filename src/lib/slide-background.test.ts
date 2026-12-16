import { describe, expect, it } from "vitest";

import { mediaItems, type MediaItem } from "./service-data";
import { slideBackground } from "./slide-background";

const item = (extra: Partial<MediaItem>): MediaItem => ({
  id: "x",
  name: "X",
  type: "Still",
  tone: "",
  ...extra,
});

describe("slideBackground", () => {
  it("has nothing for no item, or an item with no usable colors or image", () => {
    expect(slideBackground(undefined)).toBeUndefined();
    expect(slideBackground(item({ tone: "bg-red-500" }))).toBeUndefined();
  });

  it("layers the image over its gradient", () => {
    const bg = slideBackground(
      item({ tone: "from-[#2b3f6b] to-[#0f1422]", image: "/backgrounds/stage-wash.svg" }),
    );
    expect(bg?.style.background).toBe(
      'url("/backgrounds/stage-wash.svg") center / cover no-repeat, linear-gradient(to bottom right, #2b3f6b, #0f1422)',
    );
  });

  it("builds a gradient from a user-added tone, including 3-digit colors", () => {
    const bg = slideBackground(item({ tone: "from-[#f80] to-[#880000]" }));
    expect(bg?.style.background).toBe("linear-gradient(to bottom right, #f80, #880000)");
  });

  it("repeats a single color so it still draws", () => {
    const bg = slideBackground(item({ tone: "from-[#0a0d14]" }));
    expect(bg?.style.background).toBe("linear-gradient(to bottom right, #0a0d14, #0a0d14)");
  });

  it("marks only the light backgrounds as light", () => {
    const light = mediaItems.filter((m) => slideBackground(m)?.light).map((m) => m.name);
    expect(light).toEqual(["Linen Paper"]);
  });

  it("gives every bundled background a style", () => {
    for (const m of mediaItems) expect(slideBackground(m)).toBeDefined();
  });
});
