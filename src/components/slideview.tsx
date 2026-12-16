import { useMemo } from "react";

import type { FlatSlide, MediaItem } from "@/lib/service-data";
import { slideBackground } from "@/lib/slide-background";

type Props = {
  slide: FlatSlide | undefined;
  /** 1 = full presentation size, smaller for thumbnails/previews */
  scale?: "thumb" | "preview" | "full";
  /** Drawn behind the text. Without one, each kind of slide keeps its own look. */
  background?: MediaItem | undefined;
};

const sizes = {
  thumb: {
    body: "text-[7px] leading-tight",
    label: "text-[5px] tracking-[0.2em]",
    attr: "text-[5px]",
    pad: "px-1.5",
    gap: "mt-1",
  },
  preview: {
    body: "text-[13px] leading-snug",
    label: "text-[8px] tracking-[0.25em]",
    attr: "text-[8px]",
    pad: "px-4",
    gap: "mt-2",
  },
  full: {
    body: "text-4xl sm:text-6xl lg:text-7xl leading-[1.14]",
    label: "text-sm tracking-[0.3em]",
    attr: "text-base",
    pad: "px-16",
    gap: "mt-10",
  },
} as const;

export function SlideView({ slide, scale = "preview", background }: Props) {
  const s = sizes[scale];
  const custom = useMemo(() => slideBackground(background), [background]);
  const lineMarkup = useMemo(
    () =>
      slide && slide.kind !== "blank"
        ? slide.lines.map((line, index) => ({
            key: `${slide.id}-${index}`,
            line,
            index,
          }))
        : [],
    [slide],
  );

  if (!slide || slide.kind === "blank") {
    return <div className="h-full w-full bg-[#06080d]" />;
  }

  const onPaper = slide.kind === "lyrics" || slide.kind === "scripture";
  // Dark text on a light background; the default look is light only for lyrics and scripture.
  const light = custom ? custom.light : onPaper;

  return (
    <div
      style={custom?.style}
      className={`relative flex h-full w-full flex-col items-center justify-center text-center ${s.pad} ${
        custom
          ? light
            ? "text-paper-ink"
            : "text-foreground [text-shadow:0_2px_14px_rgb(0_0_0/0.45)]"
          : onPaper
            ? "bg-paper text-paper-ink"
            : "bg-[#0a0e18] text-foreground"
      }`}
    >
      {!custom && !onPaper && (
        <div className="stage-wash pointer-events-none absolute inset-0 opacity-70" />
      )}
      <div className="relative">
        <p
          className={`eyebrow ${s.label} ${
            light ? "text-paper-ink/45" : custom ? "text-foreground/70" : "text-beam/80"
          }`}
        >
          {slide.itemTitle} · {slide.label}
        </p>
        <div className={s.gap}>
          {lineMarkup.map(({ key, line }) => (
            <p
              key={key}
              className={`font-serif font-medium text-balance ${s.body} ${
                slide.kind === "sermon" ? "tracking-tight" : ""
              }`}
            >
              {line}
            </p>
          ))}
        </div>
        {slide.attribution && (
          <p
            className={`${s.gap} ${s.attr} ${
              light ? "text-paper-ink/45" : custom ? "text-foreground/80" : "text-muted-foreground"
            }`}
          >
            {slide.attribution}
          </p>
        )}
      </div>
    </div>
  );
}
