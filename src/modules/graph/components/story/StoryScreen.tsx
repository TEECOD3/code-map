import * as React from "react";
import { ArrowLeftIcon, ArrowRightIcon, CloseIcon, ExternalLinkIcon } from "teecode-ui/icons";
import { BookOpenIcon, NetworkIcon } from "@/components/icons";
import { cn } from "@/utils/cn";
import { ROUTES, editorHref } from "@/lib/routes";
import { STORY_CODE_WIDTH } from "../../graph.constants";
import { FRAMEWORK_LABEL } from "../../graph.story";
import type { CodeGraph, Story, StoryApp, StoryChapter, StoryRef } from "../../graph.types";
import { useStory, useStoryApps } from "../../usecases/useStory";
import { CodeView } from "../CodeView";
import { StoryChapterView } from "./StoryChapterView";
import { StoryActionsContext, type StoryActions } from "./StoryParts";

const chapterLabel = (chapter: StoryChapter): string =>
  chapter.type === "page" ? chapter.route : chapter.title;

function AppPicker({ apps, onPick }: { apps: StoryApp[]; onPick: (name: string) => void }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <BookOpenIcon className="size-6 text-[var(--map-muted)]" aria-hidden />
      <h2 className="mt-3 text-[26px] font-semibold tracking-tight">Pick an app to read</h2>
      <p className="mt-2 text-[14px] leading-relaxed text-[var(--map-muted)]">
        Each frontend app gets its own story: how it boots, the map of its pages, and for every page what it
        draws, which queries it runs, what those queries reach, and where the page leads next.
      </p>
      {apps.length ? (
        <ul className="mt-6 grid gap-2 sm:grid-cols-2">
          {apps.map((app) => (
            <li key={app.name}>
              <button
                type="button"
                onClick={() => onPick(app.name)}
                className="group flex w-full items-center gap-3 rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] p-3.5 text-left transition-colors hover:border-[var(--map-edge)]"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{app.short}</span>
                  <span className="block truncate font-mono text-[11.5px] text-[var(--map-muted)]">
                    {FRAMEWORK_LABEL[app.framework]} · {app.pages} {app.pages === 1 ? "page" : "pages"} ·{" "}
                    {app.dir || "root"}
                  </span>
                </span>
                <ArrowRightIcon
                  className="size-4 text-[var(--map-subtle)] transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-xl border border-dashed border-[var(--map-line)] px-4 py-3 text-[13px] text-[var(--map-muted)]">
          No frontend app was found. The story needs a workspace that depends on React, Next.js, Expo, Remix
          or a React router.
        </p>
      )}
    </div>
  );
}

function Contents({
  story,
  current,
  apps,
  onApp,
  onChapter,
}: {
  story: Story;
  current: string;
  apps: StoryApp[];
  onApp: (name: string) => void;
  onChapter: (id: string) => void;
}) {
  return (
    <nav aria-label="Chapters" className="flex h-full flex-col">
      <div className="border-b border-[var(--map-line)] p-3">
        <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--map-subtle)] uppercase">
          App
          <select
            value={story.app.name}
            onChange={(event) => onApp(event.target.value)}
            className="h-9 rounded-lg border border-[var(--map-line)] bg-[var(--map-card-head)] px-2 text-[13px] font-medium text-[var(--map-ink)] normal-case"
          >
            {apps.map((app) => (
              <option key={app.name} value={app.name}>
                {app.short} · {app.pages} pages
              </option>
            ))}
          </select>
        </label>
      </div>
      <ol className="min-h-0 flex-1 overflow-y-auto p-2">
        {story.chapters.map((chapter) => {
          const active = chapter.id === current;
          return (
            <li key={chapter.id}>
              <button
                type="button"
                onClick={() => onChapter(chapter.id)}
                title={chapterLabel(chapter)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors",
                  active
                    ? "bg-[var(--map-focus)] font-semibold text-[var(--map-ink)]"
                    : "text-[var(--map-muted)] hover:bg-[var(--map-card-head)] hover:text-[var(--map-ink)]",
                )}
              >
                <span className="w-5 shrink-0 text-right font-mono text-[11px] text-[var(--map-subtle)]">
                  {chapter.type === "prologue" ? "·" : chapter.number}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate",
                    chapter.type === "page" && "font-mono text-[12.5px]",
                  )}
                >
                  {chapterLabel(chapter)}
                </span>
                {chapter.type === "page" && chapter.queries.length + chapter.mutations.length > 0 ? (
                  <span className="font-mono text-[10.5px] text-[var(--map-subtle)]">
                    {chapter.queries.length + chapter.mutations.length}q
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function CodePanel({
  graph,
  project,
  target,
  canOpenEditor,
  onClose,
  onOpenMap,
  onPick,
}: {
  graph: CodeGraph;
  project: string;
  target: StoryRef;
  canOpenEditor: boolean;
  onClose: () => void;
  onOpenMap: (symbolId: string) => void;
  onPick: (symbolId: string) => void;
}) {
  return (
    <section
      aria-label="Code"
      className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[var(--map-line)] bg-[var(--map-card)]"
    >
      <header className="flex items-center gap-2 border-b border-[var(--map-line)] px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-[13px] font-semibold">{target.label}</p>
          <p className="truncate font-mono text-[11.5px] text-[var(--map-muted)]">
            {target.path}
            {target.line ? `:${target.line}` : ""}
          </p>
        </div>
        {target.kind !== "module" ? (
          <button
            type="button"
            onClick={() => onOpenMap(target.symbolId)}
            title="Show its links on the map"
            className="grid size-8 place-items-center rounded-lg text-[var(--map-muted)] hover:bg-[var(--map-card-head)] hover:text-[var(--map-ink)]"
          >
            <NetworkIcon className="size-4" />
          </button>
        ) : null}
        {canOpenEditor ? (
          <a
            href={editorHref(graph.root, target.file, target.line)}
            title="Open in your editor"
            className="grid size-8 place-items-center rounded-lg text-[var(--map-muted)] hover:bg-[var(--map-card-head)] hover:text-[var(--map-ink)]"
          >
            <ExternalLinkIcon className="size-4" />
          </a>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the code"
          className="grid size-8 place-items-center rounded-lg text-[var(--map-muted)] hover:bg-[var(--map-card-head)] hover:text-[var(--map-ink)]"
        >
          <CloseIcon className="size-4" />
        </button>
      </header>
      <CodeView
        graph={graph}
        project={project}
        fileId={target.file}
        range={target.line > 0 ? { start: target.line, end: target.endLine || target.line } : undefined}
        currentId={target.symbolId}
        onPick={onPick}
      />
    </section>
  );
}

export interface StoryScreenProps {
  graph: CodeGraph;
  project: string;
  app: string;
  chapter?: string;
  canOpenEditor: boolean;
  onNavigate: (href: string, replace?: boolean) => void;
}

export function StoryScreen({ graph, project, app, chapter, canOpenEditor, onNavigate }: StoryScreenProps) {
  const apps = useStoryApps(graph);
  const story = useStory(graph, app || undefined);
  const [code, setCode] = React.useState<StoryRef | null>(null);
  const article = React.useRef<HTMLDivElement>(null);

  const chapters = React.useMemo(() => story?.chapters ?? [], [story]);
  const currentIndex = Math.max(
    0,
    chapters.findIndex((entry) => entry.id === chapter),
  );
  const current = chapters[currentIndex];
  const previous = chapters[currentIndex - 1];
  const next = chapters[currentIndex + 1];

  const openChapter = React.useCallback((id: string) => onNavigate(ROUTES.STORY(app, id)), [app, onNavigate]);

  React.useEffect(() => {
    article.current?.scrollTo({ top: 0 });
  }, [current?.id]);

  React.useEffect(() => {
    if (app && graph && !story && apps.length) onNavigate(ROUTES.STORY(), true);
  }, [app, graph, story, apps.length, onNavigate]);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing =
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName));
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.key === "ArrowRight" || event.key === "j") && next) openChapter(next.id);
      if ((event.key === "ArrowLeft" || event.key === "k") && previous) openChapter(previous.id);
      if (event.key === "Escape") setCode(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, previous, openChapter]);

  const actions = React.useMemo<StoryActions>(
    () => ({
      openRef: (ref) => setCode(ref),
      openChapter,
      chapterTitle: (id) => {
        const found = chapters.find((entry) => entry.id === id);
        return found ? chapterLabel(found) : undefined;
      },
      activeRef: code ? `${code.symbolId}:${code.label}` : null,
    }),
    [openChapter, chapters, code],
  );

  const pickSymbol = (symbolId: string) => {
    const symbol = graph.symbols.get(symbolId);
    const file = symbol ? graph.files.get(symbol.file) : undefined;
    if (!symbol || !file) return;
    setCode({
      symbolId,
      name: symbol.name,
      label: symbol.name,
      file: file.id,
      path: file.path,
      line: symbol.line,
      endLine: symbol.endLine,
      kind: symbol.kind,
      layer: symbol.workspace === app ? "code" : "shared",
      shared: symbol.workspace !== app,
    });
  };

  if (!story || !current) {
    return (
      <div className="h-full overflow-y-auto rounded-xl border border-[var(--map-line)] bg-[var(--map-card)]">
        <AppPicker apps={apps} onPick={(name) => onNavigate(ROUTES.STORY(name))} />
      </div>
    );
  }

  return (
    <StoryActionsContext.Provider value={actions}>
      <div className="flex h-full gap-3">
        <aside className="hidden w-[248px] shrink-0 overflow-hidden rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] lg:block">
          <Contents
            story={story}
            current={current.id}
            apps={apps}
            onApp={(name) => onNavigate(ROUTES.STORY(name))}
            onChapter={openChapter}
          />
        </aside>
        <div
          ref={article}
          className={cn(
            "min-w-0 flex-1 overflow-y-auto rounded-xl border border-[var(--map-line)] bg-[var(--map-card)]",
            code && "hidden xl:block",
          )}
        >
          <article className="mx-auto w-full max-w-[780px] px-5 py-8 sm:px-8">
            <div className="mb-6 lg:hidden">
              <select
                value={current.id}
                onChange={(event) => openChapter(event.target.value)}
                aria-label="Chapter"
                className="h-9 w-full rounded-lg border border-[var(--map-line)] bg-[var(--map-card-head)] px-2 text-[13px]"
              >
                {chapters.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.type === "prologue" ? "Prologue" : `${entry.number}. ${chapterLabel(entry)}`}
                  </option>
                ))}
              </select>
            </div>
            <StoryChapterView chapter={current} />
            <nav
              aria-label="Next and previous chapter"
              className="mt-12 grid grid-cols-2 gap-3 border-t border-[var(--map-line)] pt-5"
            >
              {previous ? (
                <button
                  type="button"
                  onClick={() => openChapter(previous.id)}
                  className="group flex flex-col items-start gap-0.5 rounded-xl border border-[var(--map-line)] p-3 text-left hover:border-[var(--map-edge)]"
                >
                  <span className="flex items-center gap-1 text-[12px] text-[var(--map-muted)]">
                    <ArrowLeftIcon className="size-3.5" aria-hidden /> Previous
                  </span>
                  <span className="truncate text-[13.5px] font-semibold">{chapterLabel(previous)}</span>
                </button>
              ) : (
                <span />
              )}
              {next ? (
                <button
                  type="button"
                  onClick={() => openChapter(next.id)}
                  className="group col-start-2 flex flex-col items-end gap-0.5 rounded-xl border border-[var(--map-line)] p-3 text-right hover:border-[var(--map-edge)]"
                >
                  <span className="flex items-center gap-1 text-[12px] text-[var(--map-muted)]">
                    Next <ArrowRightIcon className="size-3.5" aria-hidden />
                  </span>
                  <span className="max-w-full truncate text-[13.5px] font-semibold">
                    {chapterLabel(next)}
                  </span>
                </button>
              ) : null}
            </nav>
            <p className="mt-4 text-center text-[11.5px] text-[var(--map-subtle)]">
              ← → to turn the page · click a name to read its code
            </p>
          </article>
        </div>
        {code ? (
          <div
            className="flex min-w-0 flex-1 xl:flex-none"
            style={{ width: `min(${STORY_CODE_WIDTH}px, 100%)` }}
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <CodePanel
                graph={graph}
                project={project}
                target={code}
                canOpenEditor={canOpenEditor}
                onClose={() => setCode(null)}
                onOpenMap={(symbolId) => onNavigate(ROUTES.FOCUS(symbolId))}
                onPick={pickSymbol}
              />
            </div>
          </div>
        ) : null}
      </div>
    </StoryActionsContext.Provider>
  );
}
