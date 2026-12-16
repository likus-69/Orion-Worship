import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { ArrowLeft } from "lucide-react";

import { useMediaLibrary } from "@/hooks/use-media-library";
import { usePresentationState } from "@/hooks/use-presentation-state";
import { useServicePlan } from "@/hooks/use-service-plan";
import { SlideView } from "@/components/slideview";

const title = "Service Item — Orion Worship";
const description = "Per-service-item detail view: slides, attribution, and media.";

export const Route = createFileRoute("/services/$id")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  component: ServiceItemRoute,
});

function ServiceItemRoute() {
  const { id } = Route.useParams();
  const { items } = useServicePlan();

  const item = useMemo(() => items.find((it) => it.id === id), [items, id]);
  const { backgroundId } = usePresentationState();
  const { media } = useMediaLibrary();
  const background = media.find((m) => m.id === backgroundId);

  if (!item) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-4">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Service item not found
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            No service item with id{" "}
            <code className="rounded bg-panel px-1.5 py-0.5 text-[12px]">{id}</code> exists in the
            current plan.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Back to workspace
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <header className="flex shrink-0 items-center gap-2 border-b border-hairline bg-panel px-3 py-2.5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-panel-raised/60 hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          <span className="hidden sm:inline">Workspace</span>
        </Link>
        <div className="mx-1 h-5 w-px bg-hairline" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[14px] font-semibold tracking-tight">{item.title}</h1>
          <p className="truncate text-[11px] text-muted-foreground">{item.subtitle}</p>
        </div>
        <span className="shrink-0 rounded bg-panel-raised px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
          {item.kind}
        </span>
        <span className="shrink-0 rounded bg-panel-raised px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
          {item.slides.length} slide{item.slides.length === 1 ? "" : "s"}
        </span>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-6 scroll-slim">
        <div className="mx-auto max-w-5xl">
          <p className="eyebrow mb-3">Slides</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {item.slides.map((slide, index) => (
              <div key={slide.id} className="space-y-1.5">
                <div className="overflow-hidden rounded-lg ring-1 ring-hairline">
                  <div className="aspect-video w-full">
                    <SlideView
                      slide={{ ...slide, itemId: item.id, itemTitle: item.title }}
                      scale="thumb"
                      background={background}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between px-1">
                  <span className="truncate text-[11px] text-muted-foreground">{slide.label}</span>
                  <span className="text-[10px] tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {item.slides.some((s) => s.attribution) && (
            <div className="mt-8">
              <p className="eyebrow mb-2">Attribution</p>
              <ul className="space-y-1">
                {item.slides
                  .filter((s) => s.attribution)
                  .map((s) => (
                    <li key={s.id} className="text-[12px] text-muted-foreground">
                      <span className="text-foreground/80">{s.label}</span> — {s.attribution}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          <div className="mt-8">
            <p className="eyebrow mb-2">Background</p>
            {background ? (
              <div className="flex items-center gap-3">
                <div
                  className={`size-12 rounded ring-1 ring-hairline bg-gradient-to-br ${background.tone}`}
                />
                <div>
                  <p className="text-[13px] font-medium">{background.name}</p>
                  <p className="text-[11px] text-muted-foreground">{background.type}</p>
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-muted-foreground">
                None chosen. Each slide uses its own look.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
