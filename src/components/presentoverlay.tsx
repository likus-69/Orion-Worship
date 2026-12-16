import { useEffect, useRef } from "react";

import { useIdleChrome } from "@/hooks/use-idle-chrome";
import { usePresenterKeys } from "@/hooks/use-presenter-keys";
import type { FlatSlide, MediaItem } from "@/lib/service-data";
import { SlideView } from "./slideview";

type Props = {
  slide: FlatSlide | undefined;
  /** False blacks out the output. */
  live: boolean;
  background?: MediaItem | undefined;
  index: number;
  total: number;
  onNext: () => void;
  onPrev: () => void;
  onToggleLive: () => void;
  onExit: () => void;
};

export function PresentOverlay({
  slide,
  live,
  background,
  index,
  total,
  onNext,
  onPrev,
  onToggleLive,
  onExit,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const chrome = useIdleChrome();
  usePresenterKeys({ next: onNext, prev: onPrev, black: onToggleLive });

  const exit = useRef(onExit);
  useEffect(() => {
    exit.current = onExit;
  });

  // Go full screen, and close the overlay when the browser leaves full screen
  // (Esc exits full screen first, and the key press never reaches the page).
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    // A focused button would otherwise react to Space and Enter as well.
    (document.activeElement as HTMLElement | null)?.blur();

    let entered = false;
    const onChange = () => {
      if (document.fullscreenElement === el) entered = true;
      else if (entered) exit.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") exit.current();
    };
    document.addEventListener("fullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    // Can be refused (for example without a click); the overlay still works.
    el.requestFullscreen?.().catch(() => {});

    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      window.removeEventListener("keydown", onKey);
      entered = false;
      if (document.fullscreenElement === el) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  return (
    <div
      ref={root}
      className={`fixed inset-0 z-50 bg-black ${chrome ? "" : "cursor-none"}`}
      onClick={onNext}
    >
      {live && <SlideView slide={slide} scale="full" background={background} />}
      {chrome && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between px-6 py-4 text-xs text-white/40">
          <span>
            {total === 0 ? 0 : index + 1} / {total}
            {!live && " · blacked out"}
          </span>
          <span>← → next / back · B black out · Esc exit</span>
        </div>
      )}
    </div>
  );
}
