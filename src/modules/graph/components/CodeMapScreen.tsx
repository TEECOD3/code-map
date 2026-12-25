import * as React from "react";
import { LoaderIcon } from "teecode-ui/icons";
import { BookOpenIcon } from "@/components/icons";
import { useHotkeys } from "teecode-hooks";
import { navigate, ROUTES, useMapLocation } from "@/lib/routes";
import {
  DEFAULT_KINDS,
  PANEL_WIDTH,
  DEFAULT_PROJECT,
  LOCAL_PROJECT,
  SAMPLE,
  SAMPLE_PROJECT,
} from "../graph.constants";
import type { Card, NodeKind, PanelTab, Project, SearchHit, Selection } from "../graph.types";
import { useCanvas, type CanvasView } from "../usecases/useCanvas";
import { useCodeGraph } from "../usecases/useCodeGraph";
import { useDetails } from "../usecases/useDetails";
import { useFolders } from "../usecases/useFolders";
import { useProjects } from "../usecases/useProjects";
import { useRescan } from "../usecases/useRescan";
import { DetailPanel } from "./DetailPanel";
import { FilterBar } from "./FilterBar";
import { FlowCanvas } from "./FlowCanvas";
import { ImportDialog } from "./ImportDialog";
import { ProjectMenu } from "./ProjectMenu";
import { SearchMenu } from "./SearchMenu";
import { StoryScreen } from "./story/StoryScreen";
import { TopBar, type Crumb } from "./TopBar";

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="grid h-full place-items-center p-6 text-center">{children}</div>;
}

export function CodeMapScreen() {
  const location = useMapLocation();
  const project = location.project ?? DEFAULT_PROJECT;
  const isBuiltIn = project === LOCAL_PROJECT || project === SAMPLE_PROJECT;
  const { data: projects = [] } = useProjects();
  const known = isBuiltIn || projects.some((entry) => entry.id === project);
  const { data: graph, isLoading, error, refetch } = useCodeGraph(project);
  const rescan = useRescan(project);
  const [importing, setImporting] = React.useState(false);
  const [searching, setSearching] = React.useState(false);
  const [kinds, setKinds] = React.useState<ReadonlySet<NodeKind>>(DEFAULT_KINDS);
  const [hideUnlinked, setHideUnlinked] = React.useState(false);
  const [selection, setSelection] = React.useState<Selection | null>(null);
  const [panelTab, setPanelTab] = React.useState<PanelTab>("links");

  const isStory = location.story !== undefined;
  const view: CanvasView = location.focus
    ? { type: "focus", symbolId: location.focus, depth: location.depth }
    : location.ws
      ? { type: "workspace", name: location.ws, folder: location.folder, hideUnlinked }
      : { type: "overview" };
  const model = useCanvas(graph, view, kinds);
  const details = useDetails(graph, selection);
  const folders = useFolders(graph, location.ws);

  React.useEffect(() => {
    setSelection(location.focus ? { type: "symbol", id: location.focus } : null);
  }, [location.focus, location.ws, project]);

  React.useEffect(() => {
    if (graph && !isStory && view.type === "overview" && graph.workspaces.size === 1)
      navigate(ROUTES.WORKSPACE([...graph.workspaces.keys()][0]!), true);
  }, [graph, view.type, isStory]);

  useHotkeys(
    { "mod+k": () => setSearching((open) => !open), "mod+o": () => setImporting(true) },
    { allowInInputs: true },
  );
  useHotkeys({ escape: () => setSelection(null) }, { enabled: !searching && !importing });

  const onRow = React.useCallback(
    (id: string) =>
      setSelection((current) =>
        current?.type === "symbol" && current.id === id ? null : { type: "symbol", id },
      ),
    [],
  );
  const onRowOpen = React.useCallback(
    (id: string) => navigate(ROUTES.FOCUS(id, location.depth)),
    [location.depth],
  );
  const onCard = React.useCallback((card: Card) => {
    if (card.opens?.type === "workspace") setSelection({ type: "workspace", id: card.opens.name });
    else if (card.opens?.type === "file") setSelection({ type: "file", id: card.opens.id });
  }, []);
  const onCardOpen = React.useCallback((card: Card) => {
    if (card.opens?.type === "workspace") navigate(ROUTES.WORKSPACE(card.opens.name));
    else if (card.opens?.type === "file") setSelection({ type: "file", id: card.opens.id });
  }, []);
  const clearSelection = React.useCallback(() => setSelection(null), []);

  const onPickSymbol = (id: string) => {
    const visible = model?.cards.some((card) => card.rows.some((row) => row.id === id));
    if (visible) setSelection({ type: "symbol", id });
    else navigate(ROUTES.FOCUS(id, location.depth));
  };

  const onSearchPick = (hit: SearchHit) => {
    if (hit.type === "workspace") navigate(ROUTES.WORKSPACE(hit.workspace.name));
    else if (hit.type === "symbol") navigate(ROUTES.FOCUS(hit.symbol.id, location.depth));
    else {
      navigate(ROUTES.WORKSPACE(hit.file.workspace, hit.file.folder));
      setSelection({ type: "file", id: hit.file.id });
    }
  };

  const toggleKind = (kind: NodeKind) =>
    setKinds((current) => {
      const next = new Set(current);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });

  const isSingle = graph?.workspaces.size === 1;
  const crumbs: Crumb[] = isSingle ? [] : [{ label: "Workspaces", href: ROUTES.OVERVIEW }];
  if (isStory) {
    if (graph && location.story)
      crumbs.push({
        label: graph.workspaces.get(location.story)?.short ?? location.story,
        href: ROUTES.WORKSPACE(location.story),
      });
    crumbs.push({ label: "Story", href: location.story ? ROUTES.STORY() : undefined });
  } else if (graph && view.type === "workspace")
    crumbs.push({ label: graph.workspaces.get(view.name)?.short ?? view.name });
  if (graph && view.type === "focus") {
    const symbol = graph.symbols.get(view.symbolId);
    if (symbol) {
      crumbs.push({
        label: graph.workspaces.get(symbol.workspace)?.short ?? symbol.workspace,
        href: ROUTES.WORKSPACE(symbol.workspace),
      });
      crumbs.push({ label: symbol.name });
    }
  }

  const currentProject = projects.find((entry) => entry.id === project);
  const localName = (project === LOCAL_PROJECT && graph?.root.split("/").pop()) || "Your local project";
  const projectName = project === SAMPLE_PROJECT ? SAMPLE.TITLE : (currentProject?.name ?? localName);
  const switchProject = (id: string) => navigate(ROUTES.OVERVIEW, false, id === DEFAULT_PROJECT ? null : id);
  const onImported = (imported: Project) => navigate(ROUTES.OVERVIEW, false, imported.id);
  const onRescan = () => {
    if (!isBuiltIn && !currentProject?.reopenable) setImporting(true);
    else rescan.mutate();
  };
  const rescanLabel = rescan.progress
    ? rescan.progress.phase === "reading"
      ? `Reading ${rescan.progress.files.toLocaleString()}…`
      : "Mapping…"
    : undefined;

  const stats = graph
    ? `${isSingle ? "" : `${graph.workspaces.size} workspaces · `}${graph.files.size} files · ${graph.symbols.size} symbols · ${graph.linkCount} links`
    : undefined;

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <div className="absolute inset-0">
        {!known ? (
          <Centered>
            <div className="flex max-w-md flex-col items-center gap-3">
              <p className="text-[15px] font-semibold">This project isn’t open any more.</p>
              <p className="text-[13px] text-[var(--map-muted)]">
                Folders you open are kept in this tab only, so reloading or opening a link to one forgets it.
                Open the folder again to map it.
              </p>
              <div className="mt-1 flex gap-2">
                <button
                  type="button"
                  onClick={() => setImporting(true)}
                  className="h-9 rounded-lg bg-[var(--map-ink)] px-4 text-[13px] font-medium text-[var(--map-card)]"
                >
                  Open a folder
                </button>
                <button
                  type="button"
                  onClick={() => switchProject(DEFAULT_PROJECT)}
                  className="h-9 rounded-lg border border-[var(--map-line)] bg-[var(--map-card)] px-4 text-[13px] font-medium"
                >
                  {DEFAULT_PROJECT === LOCAL_PROJECT ? "Back to your project" : "See the sample"}
                </button>
              </div>
            </div>
          </Centered>
        ) : isLoading ? (
          <Centered>
            <div className="flex flex-col items-center gap-3">
              <LoaderIcon className="size-6 animate-spin text-[var(--map-muted)]" />
              <p className="text-[15px] font-semibold">
                {project === SAMPLE_PROJECT ? "Opening" : "Scanning"} {projectName}…
              </p>
              <p className="max-w-sm text-[13px] text-[var(--map-muted)]">
                {project === SAMPLE_PROJECT
                  ? "A real online shop, so you can look around before opening your own code."
                  : "Reading every TypeScript and JavaScript file and working out what uses what. This takes a few seconds."}
              </p>
            </div>
          </Centered>
        ) : error ? (
          <Centered>
            <div className="flex max-w-md flex-col items-center gap-3">
              <p className="text-[15px] font-semibold">The scan didn’t finish.</p>
              <p className="font-mono text-[12px] text-[var(--map-muted)]">
                {error instanceof Error ? error.message : String(error)}
              </p>
              <button
                type="button"
                onClick={() => void refetch()}
                className="h-9 rounded-lg bg-[var(--map-ink)] px-4 text-[13px] font-medium text-[var(--map-card)]"
              >
                Try again
              </button>
            </div>
          </Centered>
        ) : isStory && graph ? (
          <div className="absolute inset-x-3 top-[76px] bottom-3">
            <StoryScreen
              graph={graph}
              project={project}
              app={location.story ?? ""}
              chapter={location.chapter}
              canOpenEditor={project === LOCAL_PROJECT}
              onNavigate={(href, replace) => navigate(href, replace)}
            />
          </div>
        ) : model && model.cards.length ? (
          <FlowCanvas
            model={model}
            selectedId={selection?.id ?? null}
            onRow={onRow}
            onRowOpen={onRowOpen}
            onCard={onCard}
            onCardOpen={onCardOpen}
            onBackgroundClick={clearSelection}
            rightInset={view.type === "focus" ? 380 : 0}
          />
        ) : (
          <Centered>
            <div className="flex max-w-sm flex-col items-center gap-2">
              <p className="text-[15px] font-semibold">
                {view.type === "focus" && graph && !graph.symbols.has(view.symbolId)
                  ? "That symbol isn’t in the latest scan."
                  : "Nothing to draw here."}
              </p>
              <p className="text-[13px] text-[var(--map-muted)]">
                {view.type === "workspace"
                  ? "This workspace has no symbols of the kinds you picked. Turn more kinds on, or choose another folder."
                  : "It may have been renamed or removed. Search for it again."}
              </p>
              <button
                type="button"
                onClick={() => navigate(ROUTES.OVERVIEW)}
                className="mt-2 h-9 rounded-lg border border-[var(--map-line)] bg-[var(--map-card)] px-4 text-[13px] font-medium"
              >
                Back to the whole map
              </button>
            </div>
          </Centered>
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-col gap-2">
        <TopBar
          crumbs={crumbs}
          onNavigate={(href) => navigate(href)}
          onSearch={() => setSearching(true)}
          onRescan={onRescan}
          rescanning={rescan.isPending}
          rescanLabel={rescanLabel}
          generatedAt={graph?.generatedAt}
          stats={stats}
          isSample={project === SAMPLE_PROJECT}
          onOpenFolder={() => setImporting(true)}
          projectMenu={
            <ProjectMenu
              current={project}
              currentName={projectName}
              localName={localName}
              projects={projects}
              onSwitch={switchProject}
              onOpenFolder={() => setImporting(true)}
            />
          }
        />
        {rescan.error ? (
          <p
            role="alert"
            className="pointer-events-auto self-end rounded-lg border border-[var(--map-line)] bg-[var(--map-card)] px-3 py-1.5 text-[12.5px] text-[var(--map-critical)]"
          >
            {rescan.error instanceof Error ? rescan.error.message : "The rescan failed."}
          </p>
        ) : null}
        {graph && !isStory ? (
          <div className="flex items-start gap-2 max-md:flex-col">
            {view.type !== "overview" ? (
              <FilterBar
                kinds={kinds}
                onToggleKind={toggleKind}
                showKinds
                folder={
                  view.type === "workspace"
                    ? {
                        value: view.folder,
                        options: folders,
                        onChange: (folder) => navigate(ROUTES.WORKSPACE(view.name, folder), true),
                      }
                    : undefined
                }
                hideUnlinked={
                  view.type === "workspace" ? { value: hideUnlinked, onChange: setHideUnlinked } : undefined
                }
                depth={
                  view.type === "focus"
                    ? {
                        value: view.depth,
                        onChange: (depth) => navigate(ROUTES.FOCUS(view.symbolId, depth), true),
                      }
                    : undefined
                }
              />
            ) : null}
            {view.type === "overview" ? (
              <p className="pointer-events-auto rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] px-3 py-2 text-[12.5px] text-[var(--map-muted)]">
                {stats}. Lines show how many links one workspace has into another. Open a workspace to see its
                files.
              </p>
            ) : null}
            {view.type === "overview" ||
            (view.type === "workspace" && graph.workspaces.get(view.name)?.framework) ? (
              <button
                type="button"
                onClick={() => navigate(ROUTES.STORY(view.type === "workspace" ? view.name : ""))}
                className="pointer-events-auto flex h-[34px] shrink-0 items-center gap-2 rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] px-3 text-[12.5px] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-[var(--map-edge)]"
              >
                <BookOpenIcon className="size-4" aria-hidden />
                {view.type === "workspace" ? "Read the story" : "Read an app’s story"}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {!isStory && model?.notes.length ? (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 max-md:bottom-20 flex -translate-x-1/2 flex-col items-center gap-1.5">
          {model.notes.map((note) => (
            <p
              key={note}
              className="rounded-lg border border-[var(--map-line)] bg-[var(--map-card)] px-3 py-1.5 text-[12px] text-[var(--map-muted)] shadow-sm"
            >
              {note}
            </p>
          ))}
        </div>
      ) : null}

      {!isStory && details && graph ? (
        <div
          className="pointer-events-none absolute top-[132px] right-3 bottom-16 z-20 flex transition-[width] duration-200"
          style={{
            width: `min(${details.type !== "workspace" && panelTab === "code" ? PANEL_WIDTH.code : PANEL_WIDTH.links}px, calc(100% - 1.5rem))`,
          }}
        >
          <DetailPanel
            details={details}
            graph={graph}
            project={project}
            canOpenEditor={project === LOCAL_PROJECT}
            tab={panelTab}
            onTab={setPanelTab}
            root={graph.root}
            depth={location.depth}
            onClose={clearSelection}
            onNavigate={(href) => navigate(href)}
            onPickSymbol={onPickSymbol}
            onPickFile={(id) => setSelection({ type: "file", id })}
          />
        </div>
      ) : null}

      <SearchMenu graph={graph} open={searching} onOpenChange={setSearching} onPick={onSearchPick} />
      <ImportDialog open={importing} onOpenChange={setImporting} onImported={onImported} />
    </div>
  );
}
