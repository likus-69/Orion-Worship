// Keys a presenter can press, including the ones wireless clickers send.
export type PresenterAction = "next" | "prev" | "black" | "fullscreen";

type KeyInfo = Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "metaKey" | "repeat">;

/** What a key press means, or undefined if it isn't a presenter key. */
export function presenterAction(e: KeyInfo): PresenterAction | undefined {
  // Browser shortcuts stay untouched, and a held key can't skip through slides.
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return undefined;
  switch (e.key) {
    case "ArrowRight":
    case "ArrowDown":
    case "PageDown":
    case " ":
    case "Enter":
      return "next";
    case "ArrowLeft":
    case "ArrowUp":
    case "PageUp":
    case "Backspace":
      return "prev";
    // Most clickers' "blank screen" button sends "b" or ".".
    case "b":
    case "B":
    case ".":
      return "black";
    case "f":
    case "F":
      return "fullscreen";
    default:
      return undefined;
  }
}
