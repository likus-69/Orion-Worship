import { describe, expect, it } from "vitest";

import { formatTags, parseTags } from "./tags";

describe("parseTags", () => {
  it("splits on commas and trims", () => {
    expect(parseTags("grace, classic ,worship")).toEqual(["grace", "classic", "worship"]);
  });
  it("ignores empty pieces and a trailing comma", () => {
    expect(parseTags("grace, ,, classic,")).toEqual(["grace", "classic"]);
    expect(parseTags("")).toEqual([]);
  });
  it("drops repeats regardless of case", () => {
    expect(parseTags("Grace, grace, GRACE")).toEqual(["Grace"]);
  });
  it("round-trips through formatTags", () => {
    expect(parseTags(formatTags(["a", "b"]))).toEqual(["a", "b"]);
  });
});
