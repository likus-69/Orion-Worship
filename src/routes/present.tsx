import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo } from "react";

import { SlideView } from "@/components/slideview";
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
  const { currentSlideId, live, hydrated, setCurrentSlideId } = usePresentationState();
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

  const slideIndexById = useMemo(
    () => new Map(flatSlides.map((slide, index) => [slide.id, index])),
    [flatSlides],
  );

  const index = useMemo(() => {
    const i = slideIndexById.get(currentSlideId);
    if (i === undefined) return 0;
    return Math.max(0, Math.min(i, flatSlides.length - 1));
  }, [currentSlideId, slideIndexById, flatSlides.length]);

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

  // Keyboard nav: arrows / space advance, back goes back. Writes to the
  // shared store so the operator window follows along.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        go(index + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        go(index - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  // While blacked out, an empty plan stays black too.
  if (!current && visible) {
    return (
      <div className="grid min-h-screen place-items-center bg-black text-white/60">
        <div className="text-center">
          <p className="text-sm">No slides to present.</p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/20"
          >
            Open the workspace
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black" onClick={() => go(index + 1)} role="presentation">
      {visible && current && (
        <>
          <SlideView slide={current} scale="full" />
          {/* Operator-only chrome — low-contrast, bottom corner. */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between px-6 py-4 text-xs text-white/40">
            <span>
              {index + 1} / {flatSlides.length} · {current.itemTitle}
            </span>
            <span>
              ← → to navigate ·{" "}
              <Link to="/" className="pointer-events-auto underline-offset-2 hover:underline">
                workspace
              </Link>
            </span>
          </div>
        </>
      )}
    </div>
  );
}
