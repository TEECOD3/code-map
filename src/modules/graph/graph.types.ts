export type WorkspaceKind = "app" | "package";

export type SymbolKind = "component" | "hook" | "function" | "class" | "object" | "value";

export type LinkKind = "renders" | "calls" | "uses";

export type FileRole = "route" | "layout" | "barrel" | "module";

export type Framework = "next" | "expo" | "remix" | "tanstack" | "react-router" | "vite" | "cra" | "react";

export interface ApiWorkspace {
  name: string;
  dir: string;
  group: string;
  kind: WorkspaceKind;
  dependsOn: ReadonlyArray<string>;
  external: Readonly<Record<string, number>>;
  framework?: Framework | null;
}

export type RouteSource = "file" | "code";

export interface OutlineNode {
  name: string;
  children: OutlineNode[];
}

interface FactAt {
  owner: string;
  member?: string;
  line: number;
}

export type ApiFact =
  | { type: "entry"; workspace: string; file: string; via: string }
  | {
      type: "route";
      workspace: string;
      file: string;
      path: string;
      component: string | null;
      line: number;
      role: "page" | "layout";
      source: RouteSource;
    }
  | (FactAt & {
      type: "query";
      mode: "query" | "mutation";
      hook: string;
      key: string;
      fn: string | null;
      target: string | null;
      targetMember?: string;
    })
  | (FactAt & { type: "http"; method: string; url: string; client: string })
  | (FactAt & { type: "navigate"; to: string; via: string })
  | { type: "member"; owner: string; member: string; to: string; members?: ReadonlyArray<string> }
  | { type: "outline"; owner: string; tree: OutlineNode[] };

export interface ApiFile {
  id: string;
  workspace: string;
  lines: number;
  role: FileRole;
  imports: ReadonlyArray<string>;
}

export interface SymbolMember {
  name: string;
  line: number;
  endLine: number;
}

export interface ApiSymbol {
  id: string;
  file: string;
  name: string;
  kind: SymbolKind;
  exported: boolean;
  line: number;
  endLine: number;
  members?: ReadonlyArray<SymbolMember>;
}

export interface ApiLink {
  from: string;
  to: string;
  kind: LinkKind;
  count: number;
  members?: ReadonlyArray<string>;
}

export interface ApiCodeGraph {
  root: string;
  generatedAt: string;
  durationMs: number;
  workspaces: ReadonlyArray<ApiWorkspace>;
  files: ReadonlyArray<ApiFile>;
  symbols: ReadonlyArray<ApiSymbol>;
  links: ReadonlyArray<ApiLink>;
  facts?: ReadonlyArray<ApiFact>;
}

export type NodeKind = SymbolKind | "module";

export type KindCounts = Record<NodeKind, number>;

export interface Workspace extends ApiWorkspace {
  short: string;
  fileIds: string[];
  counts: KindCounts;
}

export interface CodeFile extends ApiFile {
  name: string;
  path: string;
  folder: string;
  symbolIds: string[];
}

export interface CodeSymbol {
  id: string;
  file: string;
  workspace: string;
  name: string;
  kind: NodeKind;
  exported: boolean;
  line: number;
  endLine: number;
  members?: ReadonlyArray<SymbolMember>;
}

export interface Link {
  from: string;
  to: string;
  kind: LinkKind;
  count: number;
  members: ReadonlyArray<string>;
}

export interface WorkspaceLink {
  from: string;
  to: string;
  count: number;
}

export interface CodeGraph {
  root: string;
  generatedAt: string;
  durationMs: number;
  workspaces: ReadonlyMap<string, Workspace>;
  files: ReadonlyMap<string, CodeFile>;
  symbols: ReadonlyMap<string, CodeSymbol>;
  outgoing: ReadonlyMap<string, ReadonlyArray<Link>>;
  incoming: ReadonlyMap<string, ReadonlyArray<Link>>;
  workspaceLinks: ReadonlyArray<WorkspaceLink>;
  linkCount: number;
  facts: ReadonlyArray<ApiFact>;
}

export type CardTone = "workspace" | "file" | "external";

export interface CardRow {
  id: string;
  name: string;
  kind?: NodeKind;
  meta?: string;
  exported?: boolean;
  focus?: boolean;
  interactive: boolean;
}

export interface Card {
  id: string;
  title: string;
  subtitle: string;
  tone: CardTone;
  opens?: { type: "workspace"; name: string } | { type: "file"; id: string };
  rows: CardRow[];
  width: number;
  height: number;
  x: number;
  y: number;
}

export interface CardLink {
  id: string;
  source: string;
  target: string;
  sourceHandle: string;
  targetHandle: string;
  kind: LinkKind | "depends";
  count: number;
  ends: ReadonlyArray<string>;
}

export interface CanvasModel {
  key: string;
  cards: Card[];
  links: CardLink[];
  notes: string[];
}

export interface WorkspaceViewOptions {
  kinds: ReadonlySet<NodeKind>;
  folder: string;
  hideUnlinked: boolean;
}

export interface FocusViewOptions {
  kinds: ReadonlySet<NodeKind>;
  depth: number;
}

export interface Neighbour {
  symbol: CodeSymbol;
  link: Link;
}

export interface SymbolDetails {
  symbol: CodeSymbol;
  file: CodeFile;
  workspace: Workspace;
  uses: Neighbour[];
  usedBy: Neighbour[];
}

export interface FileDetails {
  file: CodeFile;
  workspace: Workspace;
  symbols: CodeSymbol[];
  imports: CodeFile[];
  importedBy: CodeFile[];
}

export interface WorkspaceDetails {
  workspace: Workspace;
  uses: Array<{ workspace: Workspace; count: number }>;
  usedBy: Array<{ workspace: Workspace; count: number }>;
  external: Array<{ name: string; count: number }>;
  topSymbols: Array<{ symbol: CodeSymbol; usedBy: number }>;
}

export type SearchHit =
  | { type: "symbol"; symbol: CodeSymbol; score: number }
  | { type: "file"; file: CodeFile; score: number }
  | { type: "workspace"; workspace: Workspace; score: number };

export type Selection =
  { type: "symbol"; id: string } | { type: "file"; id: string } | { type: "workspace"; id: string };

export interface SourceFile {
  file: string;
  text: string;
  truncated: boolean;
  version?: string;
  writable: boolean;
  readOnlyReason?: string;
  saveNote?: string;
}

export interface SaveSourceInput {
  file: string;
  text: string;
  base: SourceFile;
  force?: boolean;
}

export interface SavedSource {
  file: string;
  text: string;
  version?: string;
}

export type PanelTab = "links" | "code";

export type ProjectSource = "sample" | "folder";

export interface ApiSample {
  graph: ApiCodeGraph;
  files: Array<[string, string]>;
}

export interface Project {
  id: string;
  name: string;
  source: ProjectSource;
  files: number;
  importedAt?: string;
  reopenable: boolean;
}

export interface ImportProgress {
  phase: "reading" | "scanning";
  files: number;
}

export type FolderInput =
  | { type: "handle"; handle: FileSystemDirectoryHandle }
  | { type: "entry"; entry: FileSystemDirectoryEntry }
  | { type: "files"; files: ReadonlyArray<File> };

export interface FolderRead {
  name: string;
  files: Array<[string, string]>;
  skipped: number;
}

export type StoryLayer =
  | "route"
  | "page"
  | "component"
  | "hook"
  | "service"
  | "repository"
  | "adapter"
  | "transformer"
  | "code"
  | "shared";

export interface StoryRef {
  symbolId: string;
  name: string;
  label: string;
  file: string;
  path: string;
  line: number;
  endLine: number;
  kind: NodeKind;
  layer: StoryLayer;
  shared: boolean;
}

export interface StoryTreeNode {
  ref: StoryRef;
  children: StoryTreeNode[];
}

export interface StoryEndpoint {
  method: string;
  url: string;
  client: string;
  ref: StoryRef;
}

export interface StoryQuery {
  id: string;
  mode: "query" | "mutation";
  hook: string;
  key: string;
  owner: StoryRef;
  chain: StoryRef[];
  endpoint: StoryEndpoint | null;
}

export interface StoryNav {
  to: string;
  chapterId: string | null;
  via: string;
  from: StoryRef;
}

export interface StoryRoute {
  path: string;
  role: "page" | "layout";
  chapterId: string | null;
  page: StoryRef | null;
  file: string;
  line: number;
}

interface ChapterBase {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  lead: string[];
}

export type StoryChapter =
  | (ChapterBase & {
      type: "prologue";
      framework: string;
      counts: { pages: number; components: number; reads: number; writes: number; endpoints: number };
      packages: string[];
    })
  | (ChapterBase & {
      type: "entry";
      entry: StoryRef | null;
      via: string;
      outline: OutlineNode[];
      shell: StoryRef | null;
      shellOutline: OutlineNode[];
      shellLinks: StoryNav[];
    })
  | (ChapterBase & {
      type: "routes";
      routes: StoryRoute[];
      links: Array<{ from: string; to: string; via: string }>;
    })
  | (ChapterBase & {
      type: "page";
      route: string;
      routeFile: StoryRef | null;
      page: StoryRef | null;
      tree: StoryTreeNode[];
      hooks: StoryRef[];
      queries: StoryQuery[];
      mutations: StoryQuery[];
      leadsTo: StoryNav[];
      arrivesFrom: StoryNav[];
      redirects: StoryNav[];
      files: StoryRef[];
    })
  | (ChapterBase & {
      type: "data";
      queries: Array<{ query: StoryQuery; chapters: string[] }>;
      endpoints: Array<{ endpoint: StoryEndpoint; chapters: string[] }>;
    });

export interface StoryApp {
  name: string;
  short: string;
  dir: string;
  framework: Framework;
  pages: number;
}

export interface Story {
  app: StoryApp;
  chapters: StoryChapter[];
}
