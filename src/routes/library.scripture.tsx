import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { ArrowLeft, BookOpen } from "lucide-react";

import { useServicePlan } from "@/hooks/use-service-plan";

const title = "Scripture Library — Orion Worship";
const description =
  "Browse scripture passages currently in the service plan, with verse references and slide text.";

export const Route = createFileRoute("/library/scripture")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  component: ScriptureLibraryRoute,
});

function ScriptureLibraryRoute() {
  const { items } = useServicePlan();

  // Collect every scripture slide across the service plan, grouped by
  // the service item it belongs to.
  const grouped = useMemo(() => {
    return items
      .map((item) => ({
        item,
        passages: item.slides.filter((slide) => slide.kind === "scripture"),
      }))
      .filter((group) => group.passages.length > 0);
  }, [items]);

  const totalPassages = grouped.reduce((sum, g) => sum + g.passages.length, 0);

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
        <div className="flex items-center gap-2">
          <BookOpen className="size-4 text-beam" />
          <h1 className="text-[14px] font-semibold tracking-tight">Scripture Library</h1>
          <span className="rounded bg-panel-raised px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
            {totalPassages} passage{totalPassages === 1 ? "" : "s"}
          </span>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-6 scroll-slim">
        {grouped.length === 0 ? (
          <div className="grid place-items-center py-16 text-center text-[12px] text-muted-foreground">
            <p>No scripture passages in the current service plan.</p>
            <Link to="/" className="mt-3 text-beam underline-offset-2 hover:underline">
              Return to the workspace
            </Link>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-8">
            {grouped.map(({ item, passages }) => (
              <section key={item.id}>
                <div className="mb-3 flex items-baseline gap-2">
                  <h2 className="text-[15px] font-semibold tracking-tight">{item.title}</h2>
                  <span className="text-[11px] text-muted-foreground">{item.subtitle}</span>
                </div>
                <ul className="space-y-3">
                  {passages.map((passage) => (
                    <li
                      key={passage.id}
                      className="overflow-hidden rounded-lg ring-1 ring-hairline"
                    >
                      <div className="aspect-[16/7] w-full bg-paper px-5 py-4 text-paper-ink">
                        <p className="text-[10px] font-medium tracking-[0.2em] uppercase text-paper-ink/45">
                          {passage.label}
                        </p>
                        <div className="mt-2 space-y-1">
                          {passage.lines.map((line, i) => (
                            <p key={i} className="font-serif text-[14px] leading-snug text-balance">
                              {line}
                            </p>
                          ))}
                        </div>
                        {passage.attribution && (
                          <p className="mt-3 text-[10px] text-paper-ink/55">
                            {passage.attribution}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
