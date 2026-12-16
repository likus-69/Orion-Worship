import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";

import { useIdleChrome } from "@/hooks/use-idle-chrome";
import { usePresenterKeys } from "@/hooks/use-presenter-keys";
import { SlideView } from "@/components/slideview";
import { onScreenIndex } from "@/lib/service-plan";
import { useMediaLibrary } from "@/hooks/use-media-library";
import { useServicePlan } from "@/hooks/use-service-plan";
import { usePresentationState } from "@/hooks/use-presentation-state";

const title = "Present — Orion Worship";
const description =
  "Full-screen presentation output for Orion Worship. Open this route in a second window or on a second monitor to drive a projector or stage monitor, synced with the operator window.";

export const Route = createFileRoute("/present")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  component: PresentRoute,
});

function PresentRoute() {
  const { items, hydrated: planHydrated } = useServicePlan();
  const { currentSlideId, live, hydrated, backgroundId, setCurrentSlideId, toggleLive } =
    usePresentationState();
  const { media } = useMediaLibrary();
  const background = media.find((m) => m.id === backgroundId);
  const chrome = useIdleChrome();
  // Stay black until saved state has loaded, so a blacked-out or different
  // slide never flashes up on the projector.
  const visible = live && hydrated && planHydrated;

  // Flatten the service plan into a navigable slide list, mirroring the
  // workspace's derivation so slide ids line up across windows.
  const flatSlides = useMemo(
    () =>
      items.flatMap((item) =>
        item.slides.map((slide) => ({
          ...slide,
          itemId: item.id,
          itemTitle: item.title,
        })),
      ),
    [items],
  );

  const index = onScreenIndex(flatSlides, currentSlideId);

  const current = flatSlides[index];

  const go = useCallback(
    (next: number) => {
      if (flatSlides.length === 0) return;
      const clamped = Math.max(0, Math.min(next, flatSlides.length - 1));
      const slide = flatSlides[clamped];
      if (slide) setCurrentSlideId(slide.id);
    },
    [flatSlides, setCurrentSlideId],
  );

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen().catch(() => {});
  }, []);

  // Keys and clickers drive the shared state, so the operator window follows.
  usePresenterKeys({
    next: () => go(index + 1),
    prev: () => go(index - 1),
    black: toggleLive,
    fullscreen: toggleFullscreen,
  });

  // While blacked out, an empty plan stays black too.
  if (flatSlides.length === 0 && visible) {
    return (
      <div className="grid min-h-screen place-items-center bg-black text-white/60">
        <div className="text-center">
          <p className="text-sm">No slides to present.</p>
          {chrome && (
            <Link
              to="/"
              className="mt-4 inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/20"
            >
              Open the workspace
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`fixed inset-0 z-50 bg-black ${chrome ? "" : "cursor-none"}`}
      onClick={() => go(index + 1)}
      role="presentation"
    >
      {visible && current && <SlideView slide={current} scale="full" background={background} />}
      {/* Operator controls: only while the mouse moves, never for the audience. */}
      {chrome && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between px-6 py-4 text-xs text-white/40">
          <span>
            {current ? `${index + 1} / ${flatSlides.length} · ${current.itemTitle}` : ""}
            {!live && " · blacked out"}
          </span>
          <span>
            ← → next / back · B black out · F full screen ·{" "}
            <Link to="/" className="pointer-events-auto underline-offset-2 hover:underline">
              workspace
            </Link>
          </span>
        </div>
      )}
    </div>
  );
}
