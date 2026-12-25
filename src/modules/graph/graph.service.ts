import { graphRepository } from "./graph.repository";
import {
  LOCAL_PROJECT,
  SAMPLE_PROJECT,
  CARD_HANDLE,
  CARD_HEADER,
  CARD_PADDING,
  CARD_ROW,
  CARD_WIDTH,
  IN,
  KIND_PLURAL,
  MAX_FOCUS_SYMBOLS,
  MAX_NEIGHBOURS,
  MAX_ROWS,
  OUT,
} from "./graph.constants";
import { layoutCards, layoutOverview } from "./graph.layout";
import { buildStory, storyApps } from "./graph.story";
import type {
  CanvasModel,
  Card,
  CardLink,
  CardRow,
  CodeFile,
  CodeGraph,
  CodeSymbol,
  FileDetails,
  FolderInput,
  ImportProgress,
  SavedSource,
  SaveSourceInput,
  Project,
  FocusViewOptions,
  Link,
  NodeKind,
  SearchHit,
  SourceFile,
  Story,
  StoryApp,
  SymbolDetails,
  Workspace,
  WorkspaceDetails,
  WorkspaceViewOptions,
} from "./graph.types";

const MORE = "::more";

const cardHeight = (rows: number): number => CARD_HEADER + Math.max(rows, 1) * CARD_ROW + CARD_PADDING;

const symbolRow = (symbol: CodeSymbol, focus = false): CardRow => ({
  id: symbol.id,
  name: symbol.name,
  kind: symbol.kind,
  exported: symbol.exported,
  focus,
  interactive: true,
});

const buildCanvas = (
  key: string,
  groups: ReadonlyArray<{ card: Omit<Card, "rows" | "width" | "height" | "x" | "y">; symbols: CodeSymbol[] }>,
  links: ReadonlyArray<Link>,
  cardOf: (symbolId: string) => string | undefined,
  focusId?: string,
): CanvasModel => {
  const linkedIds = new Set<string>();
  for (const link of links) {
    linkedIds.add(link.from);
    linkedIds.add(link.to);
  }

  const rowHandle = new Map<string, string>();
  const cards: Card[] = groups.map(({ card, symbols }) => {
    let shown = symbols;
    if (symbols.length > MAX_ROWS) {
      const priority = symbols.filter((symbol) => symbol.id === focusId || linkedIds.has(symbol.id));
      const rest = symbols.filter((symbol) => !priority.includes(symbol));
      shown = [...priority, ...rest].slice(0, MAX_ROWS - 1).sort((a, b) => a.line - b.line);
    }
    const rows = shown.map((symbol) => symbolRow(symbol, symbol.id === focusId));
    for (const symbol of symbols)
      rowHandle.set(symbol.id, shown.includes(symbol) ? symbol.id : card.id + MORE);
    if (shown.length < symbols.length)
      rows.push({ id: card.id + MORE, name: `+${symbols.length - shown.length} more`, interactive: false });
    return { ...card, rows, width: CARD_WIDTH, height: cardHeight(rows.length), x: 0, y: 0 };
  });

  const merged = new Map<string, CardLink>();
  for (const link of links) {
    const source = cardOf(link.from);
    const target = cardOf(link.to);
    const from = rowHandle.get(link.from);
    const to = rowHandle.get(link.to);
    if (!source || !target || !from || !to || source === target) continue;
    const id = `${from}->${to}`;
    const existing = merged.get(id);
    if (existing) existing.count += link.count;
    else
      merged.set(id, {
        id,
        source,
        target,
        sourceHandle: from + OUT,
        targetHandle: to + IN,
        kind: link.kind,
        count: link.count,
        ends: [link.from, link.to],
      });
  }
  const cardLinks = [...merged.values()];
  return { key, cards: layoutCards(cards, cardLinks), links: cardLinks, notes: [] };
};

const fileCard = (
  file: CodeFile,
  workspace: Workspace,
  showWorkspace: boolean,
): Omit<Card, "rows" | "width" | "height" | "x" | "y"> => ({
  id: file.id,
  title: file.name,
  subtitle: showWorkspace
    ? `${workspace.short} · ${file.folder}`
    : file.path.split("/").slice(0, -1).join("/") || workspace.dir,
  tone: "file",
  opens: { type: "file", id: file.id },
});

const score = (name: string, query: string): number => {
  const lower = name.toLowerCase();
  if (lower === query) return 100;
  if (lower.startsWith(query)) return 80 - Math.min(lower.length - query.length, 30) / 2;
  const index = lower.indexOf(query);
  if (index >= 0) return 50 - index;
  let position = 0;
  for (const char of query) {
    position = lower.indexOf(char, position);
    if (position < 0) return 0;
    position += 1;
  }
  return 10;
};

export const graphService = {
  story: (graph: CodeGraph, app: string): Story | null => buildStory(graph, app),

  storyApps: (graph: CodeGraph): StoryApp[] => storyApps(graph),

  load: (project: string, fresh = false): Promise<CodeGraph> => graphRepository.get(project, fresh),

  source: (project: string, file: string): Promise<SourceFile> => graphRepository.source(project, file),

  saveSource: (project: string, input: SaveSourceInput): Promise<SavedSource> => {
    if (!input.base.writable)
      return Promise.reject(new Error(input.base.readOnlyReason ?? "This file can't be saved from here."));
    return graphRepository.save(project, input);
  },

  refresh: (project: string): Promise<CodeGraph> => graphRepository.refresh(project),

  projects: (): Project[] => graphRepository.projects(),

  importFolder: (
    input: FolderInput,
    onProgress: (progress: ImportProgress) => void,
    replaceId?: string,
  ): Promise<Project> => graphRepository.importFolder(input, onProgress, replaceId),

  rescan: async (project: string, onProgress: (progress: ImportProgress) => void): Promise<CodeGraph> => {
    if (project === LOCAL_PROJECT) return graphRepository.get(project, true);
    if (project === SAMPLE_PROJECT) return graphRepository.refresh(project);
    const input = graphRepository.folderInput(project);
    if (!input) throw new Error("This browser can't re-read the folder by itself. Open it again to rescan.");
    await graphRepository.importFolder(input, onProgress, project);
    return graphRepository.get(project);
  },

  codeTargets: (graph: CodeGraph, fileId: string): Map<string, string> => {
    const targets = new Map<string, string>();
    const file = graph.files.get(fileId);
    if (!file) return targets;
    for (const symbolId of file.symbolIds) {
      for (const link of graph.outgoing.get(symbolId) ?? []) {
        const target = graph.symbols.get(link.to);
        if (target && target.kind !== "module" && !targets.has(target.name))
          targets.set(target.name, target.id);
      }
    }
    for (const symbolId of file.symbolIds) {
      const symbol = graph.symbols.get(symbolId)!;
      if (symbol.kind !== "module") targets.set(symbol.name, symbol.id);
    }
    return targets;
  },

  overviewCanvas: (graph: CodeGraph): CanvasModel => {
    const statKinds: NodeKind[] = ["component", "hook", "function", "object"];
    const cards: Card[] = [...graph.workspaces.values()].map((workspace) => {
      const rows: CardRow[] = [
        {
          id: `${workspace.name}::files`,
          name: "Files",
          meta: String(workspace.fileIds.length),
          interactive: false,
        },
        ...statKinds
          .filter((kind) => workspace.counts[kind] > 0)
          .map((kind) => ({
            id: `${workspace.name}::${kind}`,
            name: KIND_PLURAL[kind],
            kind,
            meta: String(workspace.counts[kind]),
            interactive: false,
          })),
      ];
      return {
        id: workspace.name,
        title: workspace.short,
        subtitle: workspace.dir,
        tone: "workspace",
        opens: { type: "workspace", name: workspace.name },
        rows,
        width: 260,
        height: cardHeight(rows.length),
        x: 0,
        y: 0,
      };
    });
    const links: CardLink[] = graph.workspaceLinks.map((link) => ({
      id: `${link.from}->${link.to}`,
      source: link.from,
      target: link.to,
      sourceHandle: CARD_HANDLE + OUT,
      targetHandle: CARD_HANDLE + IN,
      kind: "depends",
      count: link.count,
      ends: [],
    }));
    const placed = layoutOverview(
      cards,
      (id) => graph.workspaces.get(id)?.group ?? "",
      (id) => graph.workspaces.get(id)?.kind === "package",
    );
    return { key: "overview", cards: placed, links, notes: [] };
  },

  folders: (graph: CodeGraph, workspaceName: string): Array<{ folder: string; files: number }> => {
    const counts = new Map<string, number>();
    for (const id of graph.workspaces.get(workspaceName)?.fileIds ?? []) {
      const folder = graph.files.get(id)!.folder;
      counts.set(folder, (counts.get(folder) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([folder, files]) => ({ folder, files }))
      .sort((a, b) => a.folder.localeCompare(b.folder));
  },

  workspaceCanvas: (graph: CodeGraph, workspaceName: string, options: WorkspaceViewOptions): CanvasModel => {
    const workspace = graph.workspaces.get(workspaceName);
    if (!workspace) return { key: `ws:${workspaceName}`, cards: [], links: [], notes: [] };
    const files = workspace.fileIds
      .map((id) => graph.files.get(id)!)
      .filter((file) => options.folder === "all" || file.folder === options.folder);
    const inView = new Set<string>();
    const groups: Array<{
      card: Omit<Card, "rows" | "width" | "height" | "x" | "y">;
      symbols: CodeSymbol[];
    }> = [];
    for (const file of files) {
      const symbols = file.symbolIds
        .map((id) => graph.symbols.get(id)!)
        .filter((symbol) => options.kinds.has(symbol.kind));
      for (const symbol of symbols) inView.add(symbol.id);
      groups.push({ card: fileCard(file, workspace, false), symbols });
    }

    const links: Link[] = [];
    const external = new Map<string, Map<string, CodeSymbol>>();
    for (const id of inView) {
      for (const link of graph.outgoing.get(id) ?? []) {
        const target = graph.symbols.get(link.to)!;
        if (!options.kinds.has(target.kind)) continue;
        if (inView.has(link.to)) links.push(link);
        else if (target.workspace !== workspaceName) {
          if (!external.has(target.workspace)) external.set(target.workspace, new Map());
          external.get(target.workspace)!.set(target.id, target);
          links.push(link);
        }
      }
    }

    const linked = new Set(links.flatMap((link) => [link.from, link.to]));
    const kept = options.hideUnlinked
      ? groups
          .map((group) => ({ ...group, symbols: group.symbols.filter((symbol) => linked.has(symbol.id)) }))
          .filter((group) => group.symbols.length > 0)
      : groups.filter((group) => group.symbols.length > 0);

    const cardOf = new Map<string, string>();
    for (const group of kept) for (const symbol of group.symbols) cardOf.set(symbol.id, group.card.id);
    for (const [name, targets] of external) {
      const other = graph.workspaces.get(name)!;
      const symbols = [...targets.values()].sort((a, b) => a.name.localeCompare(b.name));
      kept.push({
        card: {
          id: `ext:${name}`,
          title: other.short,
          subtitle: `other workspace · ${other.dir}`,
          tone: "external",
          opens: { type: "workspace", name },
        },
        symbols,
      });
      for (const symbol of symbols) cardOf.set(symbol.id, `ext:${name}`);
    }

    const model = buildCanvas(
      `ws:${workspaceName}:${options.folder}:${[...options.kinds].join(",")}:${options.hideUnlinked}`,
      kept,
      links,
      (id) => cardOf.get(id),
    );
    const empty = files.length - kept.filter((group) => group.card.tone === "file").length;
    if (empty > 0)
      model.notes.push(
        `${empty} ${empty === 1 ? "file has" : "files have"} nothing to show with these filters.`,
      );
    return model;
  },

  focusCanvas: (graph: CodeGraph, symbolId: string, options: FocusViewOptions): CanvasModel => {
    const focus = graph.symbols.get(symbolId);
    if (!focus) return { key: `focus:${symbolId}`, cards: [], links: [], notes: [] };
    const chosen = new Set([symbolId]);
    const links = new Map<string, Link>();
    const notes: string[] = [];

    const walk = (direction: "out" | "in") => {
      let frontier = [symbolId];
      for (let step = 0; step < options.depth && frontier.length; step += 1) {
        const next: string[] = [];
        for (const id of frontier) {
          const all = ((direction === "out" ? graph.outgoing : graph.incoming).get(id) ?? []).filter((link) =>
            options.kinds.has(graph.symbols.get(direction === "out" ? link.to : link.from)!.kind),
          );
          const taken = all.slice(0, MAX_NEIGHBOURS);
          if (id === symbolId && all.length > taken.length)
            notes.push(
              `Showing ${taken.length} of ${all.length} ${direction === "out" ? "things it uses" : "places that use it"}. The panel lists them all.`,
            );
          for (const link of taken) {
            const other = direction === "out" ? link.to : link.from;
            if (chosen.size >= MAX_FOCUS_SYMBOLS && !chosen.has(other)) continue;
            links.set(`${link.from}->${link.to}`, link);
            if (!chosen.has(other)) {
              chosen.add(other);
              next.push(other);
            }
          }
        }
        frontier = next;
      }
    };
    walk("out");
    walk("in");
    if (chosen.size >= MAX_FOCUS_SYMBOLS)
      notes.push(`Stopped at ${MAX_FOCUS_SYMBOLS} symbols. Lower the depth to see less.`);

    const byFile = new Map<string, CodeSymbol[]>();
    for (const id of chosen) {
      const symbol = graph.symbols.get(id)!;
      if (!byFile.has(symbol.file)) byFile.set(symbol.file, []);
      byFile.get(symbol.file)!.push(symbol);
    }
    const groups = [...byFile.entries()].map(([fileId, symbols]) => {
      const file = graph.files.get(fileId)!;
      return {
        card: fileCard(file, graph.workspaces.get(file.workspace)!, true),
        symbols: symbols.sort((a, b) => a.line - b.line),
      };
    });
    const model = buildCanvas(
      `focus:${symbolId}:${options.depth}:${[...options.kinds].join(",")}`,
      groups,
      [...links.values()],
      (id) => graph.symbols.get(id)?.file,
      symbolId,
    );
    model.notes.push(...notes);
    return model;
  },

  symbolDetails: (graph: CodeGraph, id: string): SymbolDetails | null => {
    const symbol = graph.symbols.get(id);
    if (!symbol) return null;
    const file = graph.files.get(symbol.file)!;
    return {
      symbol,
      file,
      workspace: graph.workspaces.get(symbol.workspace)!,
      uses: (graph.outgoing.get(id) ?? []).map((link) => ({ symbol: graph.symbols.get(link.to)!, link })),
      usedBy: (graph.incoming.get(id) ?? []).map((link) => ({ symbol: graph.symbols.get(link.from)!, link })),
    };
  },

  fileDetails: (graph: CodeGraph, id: string): FileDetails | null => {
    const file = graph.files.get(id);
    if (!file) return null;
    const importedBy = [...graph.files.values()].filter((other) => other.imports.includes(id));
    return {
      file,
      workspace: graph.workspaces.get(file.workspace)!,
      symbols: file.symbolIds.map((symbolId) => graph.symbols.get(symbolId)!),
      imports: file.imports
        .map((importId) => graph.files.get(importId))
        .filter((other): other is CodeFile => Boolean(other)),
      importedBy,
    };
  },

  workspaceDetails: (graph: CodeGraph, name: string): WorkspaceDetails | null => {
    const workspace = graph.workspaces.get(name);
    if (!workspace) return null;
    const byCount = (list: Array<{ workspace: Workspace; count: number }>) =>
      list.sort((a, b) => b.count - a.count);
    const used = new Map<string, number>();
    for (const fileId of workspace.fileIds) {
      for (const symbolId of graph.files.get(fileId)!.symbolIds) {
        const callers = (graph.incoming.get(symbolId) ?? []).filter(
          (link) => graph.symbols.get(link.from)!.workspace !== name,
        ).length;
        if (callers) used.set(symbolId, callers);
      }
    }
    return {
      workspace,
      uses: byCount(
        graph.workspaceLinks
          .filter((link) => link.from === name)
          .map((link) => ({ workspace: graph.workspaces.get(link.to)!, count: link.count })),
      ),
      usedBy: byCount(
        graph.workspaceLinks
          .filter((link) => link.to === name)
          .map((link) => ({ workspace: graph.workspaces.get(link.from)!, count: link.count })),
      ),
      external: Object.entries(workspace.external)
        .map(([packageName, count]) => ({ name: packageName, count }))
        .sort((a, b) => b.count - a.count),
      topSymbols: [...used.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([symbolId, usedBy]) => ({ symbol: graph.symbols.get(symbolId)!, usedBy })),
    };
  },

  search: (graph: CodeGraph, text: string, limit = 40): SearchHit[] => {
    const query = text.trim().toLowerCase();
    if (!query) return [];
    const hits: SearchHit[] = [];
    for (const workspace of graph.workspaces.values()) {
      const value = Math.max(score(workspace.short, query), score(workspace.name, query));
      if (value) hits.push({ type: "workspace", workspace, score: value + 5 });
    }
    for (const symbol of graph.symbols.values()) {
      if (symbol.kind === "module") continue;
      const value = score(symbol.name, query);
      if (value)
        hits.push({
          type: "symbol",
          symbol,
          score:
            value +
            (symbol.exported ? 3 : 0) +
            Math.min((graph.incoming.get(symbol.id)?.length ?? 0) / 10, 6),
        });
    }
    for (const file of graph.files.values()) {
      const value = Math.max(score(file.name, query), score(file.path, query) - 20);
      if (value > 0) hits.push({ type: "file", file, score: value - 2 });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, limit);
  },
};
