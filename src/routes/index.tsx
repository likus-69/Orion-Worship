import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { CenterPanel } from "@/components/centerpanel";
import { LeftPanel } from "@/components/leftpanel";
import { OutputPanel } from "@/components/outputpanel";
import { PresentOverlay } from "@/components/presentoverlay";
import { StorageBanner } from "@/components/storage-banner";
import { DataDialog } from "@/components/DataDialog";
import { Toolbar, type TabId } from "@/components/toolbar";
import { serviceItems } from "@/lib/service-data";
import {
  moveItem,
  neighbourOf,
  NO_SLIDE,
  onScreenIndex,
  removeItem,
  restoreItem,
} from "@/lib/service-plan";
import { songToServiceItem, type Song } from "@/lib/song-library";
import { useServicePlan } from "@/hooks/use-service-plan";
import { useMediaLibrary } from "@/hooks/use-media-library";
import { usePresentationState } from "@/hooks/use-presentation-state";

const title = "Orion Worship — Church Presentation Software";
const description =
  "Run your worship service from one screen: song lists and playlists, slides and media, and a live monitor output for lyrics, scripture and sermon notes.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  // Persist the service plan to OPFS so songs added during a service survive a
  // page refresh. See hooks/use-service-plan.ts for details.
  const { items, setItems, resetPlan } = useServicePlan();
  // `currentSlideId` is shared with the `/present` route via OPFS so the
  // operator window and a present window open in another tab stay in sync.
  const { currentSlideId, live, backgroundId, setCurrentSlideId, setBackgroundId, toggleLive } =
    usePresentationState();
  const { media } = useMediaLibrary();
  // Clicking the chosen background again clears it.
  const selectBackground = (id: string) => setBackgroundId(id === backgroundId ? null : id);
  const background = media.find((m) => m.id === backgroundId);
  const [activeItemId, setActiveItemId] = useState(serviceItems[1]!.id);
  const [tab, setTab] = useState<TabId | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);

  // Derive the flat slide list from state so the operator's added songs are
  // immediately navigable in the center + output panels.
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
  const serviceItemById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const index = useMemo(
    () => onScreenIndex(flatSlides, currentSlideId),
    [flatSlides, currentSlideId],
  );

  const current = flatSlides[index];
  const next = flatSlides[index + 1];

  const goTo = useCallback(
    (i: number) => {
      if (flatSlides.length === 0) return;
      const clamped = Math.min(Math.max(i, 0), flatSlides.length - 1);
      const slide = flatSlides[clamped]!;
      setCurrentSlideId(slide.id);
      setActiveItemId(slide.itemId);
    },
    [flatSlides],
  );

  const selectItem = useCallback(
    (id: string) => {
      setActiveItemId(id);
      const item = serviceItemById.get(id);
      if (item?.slides[0]) setCurrentSlideId(item.slides[0].id);
    },
    [serviceItemById],
  );

  // Adding a song never changes what's on screen. It opens in the center panel,
  // ready for the operator to click a slide.
  const handleAddSong = (song: Song) => {
    const item = songToServiceItem(song);
    setActiveItemId(item.id);
    if (items.some((existing) => existing.id === item.id)) {
      toast.info(`"${song.title}" is already in the service plan`);
      return;
    }
    // Pin the output first, so an outdated saved id can't match a new slide.
    const onScreen = current?.id ?? NO_SLIDE;
    if (currentSlideId !== onScreen) setCurrentSlideId(onScreen);
    setItems((prev) => [...prev, item]);
    toast.success(`Added "${song.title}" to the service plan`, {
      description: "Click a slide to put it on screen.",
    });
  };

  const handleMoveItem = useCallback(
    (id: string, delta: -1 | 1) => setItems((prev) => moveItem(prev, id, delta)),
    [setItems],
  );

  const handleRemoveItem = (id: string) => {
    const at = items.findIndex((item) => item.id === id);
    const item = items[at];
    if (!item) return;
    const onScreen = current?.itemId === id;
    if (onScreen && !window.confirm(`"${item.title}" is on screen now. Remove it anyway?`)) return;

    const neighbour = neighbourOf(items, id);
    if (neighbour) {
      // Move off the removed item first, so the output never jumps to the top.
      if (onScreen) setCurrentSlideId(neighbour.slides[0]!.id);
      if (onScreen || activeItemId === id) setActiveItemId(neighbour.id);
    } else {
      // The plan is emptying: nothing stays on screen.
      setCurrentSlideId(NO_SLIDE);
    }
    setItems((prev) => removeItem(prev, id));
    toast.success(`Removed "${item.title}" from the service plan`, {
      action: { label: "Undo", onClick: () => setItems((prev) => restoreItem(prev, item, at)) },
    });
  };

  const handleResetPlan = useCallback(() => {
    const ok = window.confirm(
      "Reset the service plan to the default? Songs you've added will be removed from the plan (but stay in your library).",
    );
    if (!ok) return;
    resetPlan();
    const first = serviceItems[1]!;
    setActiveItemId(first.id);
    setCurrentSlideId(first.slides[0]!.id);
    toast.success("Service plan reset to default");
  }, [resetPlan]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background stage-wash">
      <StorageBanner />
      <Toolbar
        active={tab}
        onSelect={(t) => setTab((prev) => (prev === t ? null : t))}
        onPresent={() => setPresenting(true)}
        onResetPlan={handleResetPlan}
        onOpenLibrary={() => setLibraryOpen(true)}
        onOpenData={() => setDataOpen(true)}
        live={live}
      />
      <DataDialog open={dataOpen} onOpenChange={setDataOpen} />

      <div className="flex min-h-0 flex-1">
        <LeftPanel
          activeItemId={activeItemId}
          onSelectItem={selectItem}
          serviceItems={items}
          onMoveItem={handleMoveItem}
          onRemoveItem={handleRemoveItem}
          onAddSong={handleAddSong}
          libraryOpen={libraryOpen}
          onLibraryOpenChange={setLibraryOpen}
        />
        <CenterPanel
          activeItemId={activeItemId}
          currentSlideId={currentSlideId}
          onSelectSlide={(id) => {
            const slideIndex = slideIndexById.get(id);
            if (slideIndex !== undefined) goTo(slideIndex);
          }}
          activeMediaId={backgroundId}
          background={background}
          onSelectMedia={selectBackground}
          serviceItems={items}
        />
        <OutputPanel
          current={current}
          next={next}
          live={live}
          onToggleLive={toggleLive}
          onNext={() => goTo(index + 1)}
          onPrev={() => goTo(index - 1)}
          position={
            current
              ? `Slide ${index + 1} of ${flatSlides.length}`
              : flatSlides.length > 0
                ? "Nothing on screen"
                : "No slides"
          }
          activeMediaId={backgroundId}
          background={background}
          onSelectMedia={selectBackground}
        />
      </div>

      {presenting && (
        <PresentOverlay
          slide={current}
          live={live}
          background={background}
          index={index}
          total={flatSlides.length}
          onNext={() => goTo(index + 1)}
          onPrev={() => goTo(index - 1)}
          onToggleLive={toggleLive}
          onExit={() => setPresenting(false)}
        />
      )}
    </div>
  );
}
