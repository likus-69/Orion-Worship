// Turns a media item into a slide background, and works out whether text on it
// should be dark or light.
import type { CSSProperties } from "react";

import type { MediaItem } from "./service-data";

export interface SlideBackground {
  style: CSSProperties;
  /** True for a light background, which needs dark text. */
  light: boolean;
}

// Media tones are written as Tailwind gradients like "from-[#2b3f6b] to-[#0f1422]".
// Tailwind can't generate classes for values typed at runtime, so the colors
// are read out and used directly.
const TONE_COLOR = /(?:from|to)-\[(#(?:[0-9a-f]{6}|[0-9a-f]{3}))\]/gi;

function toneColors(tone: string): string[] {
  return [...tone.matchAll(TONE_COLOR)].map((match) => match[1]!);
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const digits = hex.slice(1);
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits;
  const [r, g, b] = [0, 2, 4].map((at) => {
    const channel = parseInt(full.slice(at, at + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const LIGHT_ABOVE = 0.4;

/**
 * The background to draw behind slides for a media item, or undefined when it
 * has neither an image nor a readable gradient (slides then keep their own look).
 */
export function slideBackground(item: MediaItem | undefined): SlideBackground | undefined {
  if (!item) return undefined;
  const colors = toneColors(item.tone);
  const gradient =
    colors.length > 0
      ? `linear-gradient(to bottom right, ${colors.length === 1 ? `${colors[0]}, ${colors[0]}` : colors.join(", ")})`
      : undefined;
  if (!item.image && !gradient) return undefined;

  // The gradient sits under the image, so the slide is never bare while it loads.
  const layers = [item.image ? `url("${item.image}") center / cover no-repeat` : "", gradient]
    .filter(Boolean)
    .join(", ");
  const average =
    colors.length > 0 ? colors.reduce((sum, c) => sum + luminance(c), 0) / colors.length : 0;
  return { style: { background: layers }, light: average > LIGHT_ABOVE };
}
