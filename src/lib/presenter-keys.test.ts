import { describe, expect, it } from "vitest";

import { presenterAction } from "./presenter-keys";

const press = (key: string, extra: Partial<Parameters<typeof presenterAction>[0]> = {}) =>
  presenterAction({ key, ctrlKey: false, altKey: false, metaKey: false, repeat: false, ...extra });

describe("presenterAction", () => {
  it("maps clicker and keyboard keys to next and previous", () => {
    for (const key of ["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"]) {
      expect(press(key)).toBe("next");
    }
    for (const key of ["ArrowLeft", "ArrowUp", "PageUp", "Backspace"]) {
      expect(press(key)).toBe("prev");
    }
  });

  it("maps the clicker blank-screen keys to black out", () => {
    expect(press("b")).toBe("black");
    expect(press(".")).toBe("black");
  });

  it("maps f to full screen", () => {
    expect(press("f")).toBe("fullscreen");
  });

  it("ignores shortcuts, held keys and other keys", () => {
    expect(press("f", { ctrlKey: true })).toBeUndefined();
    expect(press("ArrowRight", { metaKey: true })).toBeUndefined();
    expect(press("PageDown", { repeat: true })).toBeUndefined();
    expect(press("x")).toBeUndefined();
    expect(press("Escape")).toBeUndefined();
  });
});
