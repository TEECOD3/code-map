import * as React from "react";
import { ArrowUpRightIcon } from "teecode-ui/icons";
import { ROUTES } from "@/lib/routes";
import {
  FlowCanvas,
  SAMPLE,
  SAMPLE_PROJECT,
  useCanvas,
  useCodeGraph,
  useDetails,
  type Card,
  type NodeKind,
} from "@/modules/graph";
import { cn } from "@/utils/cn";
import { AppLink } from "./AppLink";
import { STARTING_POINTS } from "./landing.constants";

const KINDS: ReadonlySet<NodeKind> = new Set(["component", "hook", "function", "object", "class"]);

const ignore = () => undefined;

export default function LiveMap() {
  const { data: graph, isError } = useCodeGraph(SAMPLE_PROJECT);
  const [focus, setFocus] = React.useState<string>(STARTING_POINTS[0].id);
  const model = useCanvas(graph, { type: "focus", symbolId: focus, depth: 1 }, KINDS);
  const details = useDetails(graph, { type: "symbol", id: focus });
  const summary = details?.type === "symbol" ? details.value : null;

  const openCard = (card: Card) => {
    const first = card.rows.find((row) => row.interactive);
    if (first) setFocus(first.id);
  };

  return (
    <figure className="overflow-hidden rounded-2xl border border-[var(--map-line)] bg-[var(--map-card)]">
      <div
        role="group"
        aria-label="Start from"
        className="flex gap-1.5 overflow-x-auto border-b border-[var(--map-line)] p-2.5"
      >
        {STARTING_POINTS.map((point) => (
          <button
            key={point.id}
            type="button"
            aria-pressed={focus === point.id}
            onClick={() => setFocus(point.id)}
            className={cn(
              "h-8 shrink-0 rounded-lg px-3 font-mono text-[12.5px] transition-colors",
              focus === point.id
                ? "bg-[var(--map-ink)] text-[var(--map-canvas)]"
                : "text-[var(--map-muted)] hover:text-[var(--map-ink)]",
            )}
          >
            {point.label}
          </button>
        ))}
      </div>

      <div className="relative h-[clamp(380px,60vw,480px)] bg-[var(--map-canvas)] text-left">
        {model ? (
          <FlowCanvas
            embedded
            model={model}
            selectedId={focus}
            onRow={setFocus}
            onRowOpen={setFocus}
            onCard={openCard}
            onCardOpen={openCard}
            onBackgroundClick={ignore}
          />
        ) : (
          <p className="grid h-full place-items-center text-[13px] text-[var(--map-muted)]">
            {isError ? "The sample didn’t load. Reload the page to try again." : "Drawing the map…"}
          </p>
        )}
      </div>

      <figcaption className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[var(--map-line)] px-4 py-3 text-left text-[13.5px] text-[var(--map-muted)]">
        <span aria-live="polite">
          {summary ? (
            <>
              <span className="font-mono text-[var(--map-ink)]">{summary.symbol.name}</span> is used in{" "}
              {summary.usedBy.length} {summary.usedBy.length === 1 ? "place" : "places"} and uses{" "}
              {summary.uses.length} {summary.uses.length === 1 ? "thing" : "things"}. Click any name to follow
              it.
            </>
          ) : (
            "Click any name to follow it."
          )}
        </span>
        <span className="flex items-center gap-4">
          <a
            href={SAMPLE.REPOSITORY}
            className="underline-offset-4 hover:text-[var(--map-ink)] hover:underline"
          >
            Code from {SAMPLE.TITLE}
          </a>
          <AppLink
            href={ROUTES.FOCUS(focus)}
            className="inline-flex items-center gap-1 font-medium text-[var(--map-ink)]"
          >
            Full map <ArrowUpRightIcon className="size-3.5" />
          </AppLink>
        </span>
      </figcaption>
    </figure>
  );
}
