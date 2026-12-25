import * as React from "react";
import { ArrowRightIcon, ChevronRightIcon, GlobeIcon } from "teecode-ui/icons";
import { CornerDownLeftIcon } from "@/components/icons";
import { cn } from "@/utils/cn";
import { STORY_LAYER_COLOR, STORY_LAYER_LABEL } from "../../graph.constants";
import type { OutlineNode, StoryNav, StoryQuery, StoryRef, StoryTreeNode } from "../../graph.types";

export interface StoryActions {
  openRef: (ref: StoryRef) => void;
  openChapter: (chapterId: string) => void;
  chapterTitle: (chapterId: string) => string | undefined;
  activeRef: string | null;
}

export const StoryActionsContext = React.createContext<StoryActions | null>(null);

export const useStoryActions = (): StoryActions => {
  const context = React.useContext(StoryActionsContext);
  if (!context) throw new Error("useStoryActions must be used inside a story");
  return context;
};

export function LayerTag({ layer }: { layer: StoryRef["layer"] }) {
  return (
    <span
      className="rounded px-1 font-mono text-[10px] uppercase tracking-[0.04em]"
      style={{
        color: STORY_LAYER_COLOR[layer],
        backgroundColor: `color-mix(in srgb, ${STORY_LAYER_COLOR[layer]} 12%, transparent)`,
      }}
    >
      {STORY_LAYER_LABEL[layer]}
    </span>
  );
}

export function RefChip({
  target,
  showLayer = true,
  className,
}: {
  target: StoryRef;
  showLayer?: boolean;
  className?: string;
}) {
  const { openRef, activeRef } = useStoryActions();
  const active = activeRef === `${target.symbolId}:${target.label}`;
  return (
    <button
      type="button"
      onClick={() => openRef(target)}
      title={`${target.path}${target.line ? `:${target.line}` : ""}`}
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-left font-mono text-[12px] transition-colors",
        active
          ? "border-[var(--map-edge-active)] bg-[var(--map-focus)]"
          : "border-[var(--map-line)] bg-[var(--map-card)] hover:border-[var(--map-edge)] hover:bg-[var(--map-card-head)]",
        className,
      )}
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: STORY_LAYER_COLOR[target.layer] }}
        aria-hidden
      />
      <span className="truncate">{target.label}</span>
      {showLayer ? <LayerTag layer={target.layer} /> : null}
    </button>
  );
}

export function Section({
  title,
  hint,
  count,
  children,
}: {
  title: string;
  hint?: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-9">
      <div className="mb-3 flex items-baseline gap-2">
        <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
        {count !== undefined ? (
          <span className="rounded-md bg-[var(--map-card-head)] px-1.5 font-mono text-[11px] text-[var(--map-muted)]">
            {count}
          </span>
        ) : null}
      </div>
      {hint ? <p className="-mt-1.5 mb-3 text-[13px] text-[var(--map-muted)]">{hint}</p> : null}
      {children}
    </section>
  );
}

export function Lead({ lines }: { lines: string[] }) {
  return (
    <div className="mt-5 flex flex-col gap-3 text-[15px] leading-[1.7] text-[var(--map-ink)]">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}

export function ChainFlow({ chain }: { chain: StoryRef[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-1.5">
      {chain.map((ref, position) => (
        <li key={`${ref.symbolId}:${ref.label}:${position}`} className="flex min-w-0 items-center gap-1.5">
          {position > 0 ? (
            <ArrowRightIcon className="size-3.5 shrink-0 text-[var(--map-subtle)]" aria-hidden />
          ) : null}
          <RefChip target={ref} />
        </li>
      ))}
    </ol>
  );
}

export function QueryCard({ query, usedOn }: { query: StoryQuery; usedOn?: string[] }) {
  const { openChapter, chapterTitle } = useStoryActions();
  return (
    <article className="rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] p-3.5">
      <header className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
            query.mode === "query"
              ? "bg-[color-mix(in_srgb,var(--map-kind-component)_14%,transparent)] text-[var(--map-kind-component)]"
              : "bg-[color-mix(in_srgb,var(--map-kind-object)_16%,transparent)] text-[var(--map-kind-object)]",
          )}
        >
          {query.mode === "query" ? "reads" : "writes"}
        </span>
        <span className="font-mono text-[13px] font-semibold">{query.owner.label}</span>
        <span className="text-[12px] text-[var(--map-muted)]">via {query.hook}</span>
        {query.key ? (
          <code className="ml-auto max-w-full truncate rounded-md bg-[var(--map-card-head)] px-1.5 py-0.5 font-mono text-[11.5px] text-[var(--map-muted)]">
            {query.key}
          </code>
        ) : null}
      </header>
      <div className="mt-3">
        <ChainFlow chain={query.chain} />
      </div>
      <footer className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
        {query.endpoint ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--map-line)] bg-[var(--map-card-head)] px-2 py-1 font-mono">
            <GlobeIcon className="size-3.5 text-[var(--map-muted)]" aria-hidden />
            <span className="font-semibold">{query.endpoint.method}</span>
            <span className="break-all">{query.endpoint.url}</span>
            <span className="text-[var(--map-subtle)]">· {query.endpoint.client}</span>
          </span>
        ) : (
          <span className="text-[var(--map-muted)]">
            No HTTP call at the end of this chain: the data is local or comes from a library call.
          </span>
        )}
        {usedOn?.length ? (
          <span className="ml-auto flex flex-wrap items-center gap-1">
            <span className="text-[var(--map-subtle)]">used on</span>
            {usedOn.map((chapterId) => (
              <button
                key={chapterId}
                type="button"
                onClick={() => openChapter(chapterId)}
                className="rounded-md px-1.5 py-0.5 font-mono text-[12px] text-[var(--map-ink)] hover:bg-[var(--map-card-head)]"
              >
                {chapterTitle(chapterId) ?? chapterId}
              </button>
            ))}
          </span>
        ) : null}
      </footer>
    </article>
  );
}

export function NavList({ navs, direction }: { navs: StoryNav[]; direction: "out" | "in" }) {
  const { openChapter, chapterTitle } = useStoryActions();
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {navs.map((nav) => {
        const target = nav.chapterId;
        return (
          <li
            key={`${nav.to}:${nav.from.symbolId}:${nav.via}`}
            className="flex flex-col gap-2 rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] p-3"
          >
            <button
              type="button"
              disabled={!target}
              onClick={() => target && openChapter(target)}
              className="group flex items-center gap-2 text-left disabled:cursor-default"
            >
              {direction === "in" ? (
                <CornerDownLeftIcon className="size-3.5 text-[var(--map-subtle)]" aria-hidden />
              ) : (
                <ArrowRightIcon className="size-3.5 text-[var(--map-subtle)]" aria-hidden />
              )}
              <span className="font-mono text-[13px] font-semibold">
                {direction === "in" && target ? (chapterTitle(target) ?? nav.to) : nav.to}
              </span>
              {target ? (
                <ChevronRightIcon
                  className="ml-auto size-4 text-[var(--map-subtle)] transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              ) : (
                <span className="ml-auto text-[11px] text-[var(--map-subtle)]">not a page here</span>
              )}
            </button>
            <span className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--map-muted)]">
              {nav.via} in <RefChip target={nav.from} showLayer={false} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function TreeList({ nodes, level = 0 }: { nodes: StoryTreeNode[]; level?: number }) {
  return (
    <ul
      className={cn("flex flex-col gap-1", level > 0 && "mt-1 ml-3 border-l border-[var(--map-line)] pl-3")}
    >
      {nodes.map((node) => (
        <li key={`${node.ref.symbolId}:${level}`}>
          <RefChip target={node.ref} showLayer={node.ref.shared} />
          {node.children.length ? <TreeList nodes={node.children} level={level + 1} /> : null}
        </li>
      ))}
    </ul>
  );
}

export function OutlineTree({ nodes, level = 0 }: { nodes: OutlineNode[]; level?: number }) {
  return (
    <ul
      className={cn(
        "flex flex-col gap-1 font-mono text-[12.5px]",
        level > 0 && "ml-3 border-l border-dashed border-[var(--map-line)] pl-3",
      )}
    >
      {nodes.map((node, position) => (
        <li key={`${node.name}:${position}`}>
          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--map-card-head)] px-1.5 py-0.5">
            <span className="text-[var(--map-subtle)]">&lt;</span>
            {node.name}
            <span className="text-[var(--map-subtle)]">&gt;</span>
          </span>
          {node.children.length ? <OutlineTree nodes={node.children} level={level + 1} /> : null}
        </li>
      ))}
    </ul>
  );
}

export function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] px-3.5 py-3">
      <p className="text-[12px] text-[var(--map-muted)]">{label}</p>
      <p className="mt-0.5 text-[22px] font-semibold tabular-nums tracking-tight">{value}</p>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-[var(--map-line)] px-4 py-3 text-[13px] text-[var(--map-muted)]">
      {children}
    </p>
  );
}
