import type {
  ApiFact,
  CodeGraph,
  Framework,
  OutlineNode,
  Story,
  StoryApp,
  StoryChapter,
  StoryEndpoint,
  StoryLayer,
  StoryNav,
  StoryQuery,
  StoryRef,
  StoryRoute,
  StoryTreeNode,
  Workspace,
} from "./graph.types";

type RouteFact = Extract<ApiFact, { type: "route" }>;
type QueryFact = Extract<ApiFact, { type: "query" }>;
type HttpFact = Extract<ApiFact, { type: "http" }>;
type NavigateFact = Extract<ApiFact, { type: "navigate" }>;
type MemberFact = Extract<ApiFact, { type: "member" }>;
type OutlineFact = Extract<ApiFact, { type: "outline" }>;

export const FRAMEWORK_LABEL: Record<Framework, string> = {
  next: "Next.js",
  expo: "Expo Router",
  remix: "Remix",
  tanstack: "TanStack Router",
  "react-router": "React Router",
  vite: "Vite + React",
  cra: "Create React App",
  react: "React",
};

const LAYER_RANK: Record<StoryLayer, number> = {
  adapter: 6,
  repository: 5,
  transformer: 1,
  service: 4,
  code: 2,
  hook: 1,
  shared: 2,
  component: 0,
  page: 0,
  route: 0,
};
const MAX_REACH = 900;
const MAX_TREE_DEPTH = 4;
const MAX_TREE_CHILDREN = 14;
const MAX_CHAIN_DEPTH = 9;

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

const listOf = (items: string[], limit = 4): string => {
  if (items.length === 0) return "";
  const shown = items.slice(0, limit);
  const rest = items.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} and ${plural(rest, "more", "more")}`;
  if (shown.length === 1) return shown[0]!;
  return `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
};

export const chapterIdForPath = (path: string): string => `page:${path}`;

const normalizePath = (path: string) => path.replace(/\/+$/, "") || "/";

const pathMatches = (to: string, route: string): boolean => {
  const target = normalizePath(to).split("/");
  const pattern = normalizePath(route).split("/");
  if (pattern[pattern.length - 1]?.startsWith("*")) {
    return (
      target.length >= pattern.length - 1 &&
      pattern
        .slice(0, -1)
        .every(
          (segment, index) =>
            segment === target[index] || segment.startsWith(":") || target[index]?.startsWith(":"),
        )
    );
  }
  return (
    target.length === pattern.length &&
    pattern.every(
      (segment, index) =>
        segment === target[index] || segment.startsWith(":") || target[index]!.startsWith(":"),
    )
  );
};

const outlineText = (nodes: OutlineNode[]): string => {
  const chain: string[] = [];
  let level: OutlineNode[] = nodes;
  while (level.length && chain.length < 7) {
    const node = level.find((candidate) => candidate.children.length > 0) ?? level[0]!;
    chain.push(node.name);
    level = node.children;
  }
  return chain.join(" › ");
};

class StoryIndex {
  readonly facts: {
    routes: RouteFact[];
    queries: QueryFact[];
    http: Map<string, HttpFact[]>;
    navigations: Map<string, NavigateFact[]>;
    members: Map<string, MemberFact[]>;
    outlines: Map<string, OutlineFact[]>;
    entry: Extract<ApiFact, { type: "entry" }> | undefined;
  };

  private readonly refs = new Map<string, StoryRef>();

  private readonly objectsWithMembers = new Set<string>();

  readonly graph: CodeGraph;
  readonly app: Workspace;

  constructor(graph: CodeGraph, app: Workspace) {
    this.graph = graph;
    this.app = app;
    const push = <T>(map: Map<string, T[]>, key: string, value: T) => {
      const list = map.get(key);
      if (list) list.push(value);
      else map.set(key, [value]);
    };
    const http = new Map<string, HttpFact[]>();
    const navigations = new Map<string, NavigateFact[]>();
    const members = new Map<string, MemberFact[]>();
    const outlines = new Map<string, OutlineFact[]>();
    const routes: RouteFact[] = [];
    const queries: QueryFact[] = [];
    let entry: Extract<ApiFact, { type: "entry" }> | undefined;
    for (const fact of graph.facts) {
      if (fact.type === "route" && fact.workspace === app.name) routes.push(fact);
      else if (fact.type === "entry" && fact.workspace === app.name) entry = fact;
      else if (fact.type === "query") queries.push(fact);
      else if (fact.type === "http") push(http, fact.owner, fact);
      else if (fact.type === "navigate") push(navigations, fact.owner, fact);
      else if (fact.type === "member") {
        push(members, `${fact.owner}\0${fact.member}`, fact);
        this.objectsWithMembers.add(fact.owner);
      } else if (fact.type === "outline") push(outlines, fact.owner, fact);
    }
    this.facts = { routes, queries, http, navigations, members, outlines, entry };
  }

  workspaceOf(id: string): string | undefined {
    return this.graph.symbols.get(id)?.workspace ?? this.graph.files.get(id)?.workspace;
  }

  inApp(id: string): boolean {
    return this.workspaceOf(id) === this.app.name;
  }

  ref(id: string, member?: string): StoryRef | null {
    const key = `${id}\0${member ?? ""}`;
    const cached = this.refs.get(key);
    if (cached) return cached;
    const symbol = this.graph.symbols.get(id);
    const file = this.graph.files.get(symbol?.file ?? id);
    if (!file) return null;
    const workspace = symbol?.workspace ?? file.workspace;
    const isModule = !symbol || symbol.kind === "module";
    const name = isModule ? file.name : symbol.name;
    const kind = symbol?.kind ?? "module";
    let layer: StoryLayer = "code";
    if (workspace !== this.app.name) layer = "shared";
    else if (/\.adapter\.[cm]?[tj]sx?$/.test(file.path)) layer = "adapter";
    else if (/\.repository\.[cm]?[tj]sx?$/.test(file.path)) layer = "repository";
    else if (/\.service\.[cm]?[tj]sx?$/.test(file.path)) layer = "service";
    else if (/\.transformer\.[cm]?[tj]sx?$/.test(file.path)) layer = "transformer";
    else if (kind === "hook") layer = "hook";
    else if (kind === "component") layer = file.role === "route" ? "page" : "component";
    else if (file.role === "route") layer = "route";
    const memberRange = member ? symbol?.members?.find((entry) => entry.name === member) : undefined;
    const ref: StoryRef = {
      symbolId: isModule ? file.id : symbol.id,
      name,
      label: member ? `${name}.${member}` : name,
      file: file.id,
      path: file.path,
      line: memberRange?.line ?? symbol?.line ?? 0,
      endLine: memberRange?.endLine ?? symbol?.endLine ?? 0,
      kind,
      layer,
      shared: workspace !== this.app.name,
    };
    this.refs.set(key, ref);
    return ref;
  }

  reach(starts: ReadonlyArray<string>, stopAt: ReadonlySet<string> = new Set()): Map<string, number> {
    const depth = new Map<string, number>();
    const queue: string[] = [];
    for (const id of starts) {
      if (!depth.has(id)) {
        depth.set(id, 0);
        queue.push(id);
      }
    }
    while (queue.length && depth.size < MAX_REACH) {
      const id = queue.shift()!;
      if (!this.inApp(id)) continue;
      const level = depth.get(id)!;
      for (const link of this.graph.outgoing.get(id) ?? []) {
        if (depth.has(link.to) || stopAt.has(link.to)) continue;
        const target = this.graph.symbols.get(link.to);
        if (!target || target.kind === "value") continue;
        depth.set(link.to, level + 1);
        queue.push(link.to);
      }
    }
    return depth;
  }

  tree(rootId: string, seen: Set<string>, level = 0): StoryTreeNode[] {
    if (level >= MAX_TREE_DEPTH) return [];
    const nodes: StoryTreeNode[] = [];
    for (const link of this.graph.outgoing.get(rootId) ?? []) {
      if (nodes.length >= MAX_TREE_CHILDREN) break;
      const target = this.graph.symbols.get(link.to);
      if (!target || target.kind !== "component" || seen.has(target.id)) continue;
      seen.add(target.id);
      const ref = this.ref(target.id);
      if (!ref) continue;
      nodes.push({ ref, children: ref.shared ? [] : this.tree(target.id, seen, level + 1) });
    }
    return nodes;
  }

  navigationsOf(ids: Iterable<string>): NavigateFact[] {
    const found: NavigateFact[] = [];
    for (const id of ids) found.push(...(this.facts.navigations.get(id) ?? []));
    return found;
  }

  outlineOf(ids: Iterable<string>): OutlineNode[] {
    const trees: OutlineNode[] = [];
    for (const id of ids) for (const fact of this.facts.outlines.get(id) ?? []) trees.push(...fact.tree);
    return trees;
  }

  private nextStates(state: { id: string; member?: string }): Array<{ id: string; member?: string }> {
    if (state.member && this.graph.files.has(state.id)) {
      const direct = `${state.id}#${state.member}`;
      if (this.graph.symbols.has(direct)) return [{ id: direct }];
      return (this.graph.outgoing.get(state.id) ?? [])
        .filter((link) => this.graph.files.has(link.to))
        .map((link) => ({ id: link.to, member: state.member }));
    }
    if (state.member && this.objectsWithMembers.has(state.id)) {
      return (this.facts.members.get(`${state.id}\0${state.member}`) ?? []).map((ref) => ({
        id: ref.to,
        member: ref.members?.[0],
      }));
    }
    const next: Array<{ id: string; member?: string }> = [];
    for (const link of this.graph.outgoing.get(state.id) ?? []) {
      const target = this.graph.symbols.get(link.to);
      if (!target || target.kind === "component" || target.kind === "value") continue;
      if (link.members.length)
        for (const member of link.members.slice(0, 6)) next.push({ id: link.to, member });
      else next.push({ id: link.to });
    }
    return next;
  }

  private httpAt(state: { id: string; member?: string }): HttpFact | undefined {
    return (this.facts.http.get(state.id) ?? []).find(
      (fact) => !fact.member || !state.member || fact.member === state.member,
    );
  }

  private queries = new Map<string, StoryQuery>();

  query(fact: QueryFact): StoryQuery | null {
    const id = `${fact.owner}:${fact.line}`;
    const cached = this.queries.get(id);
    if (cached) return cached;
    const owner = this.ref(fact.owner, fact.member);
    if (!owner) return null;
    const start: { id: string; member?: string } = {
      id: fact.target ?? fact.owner,
      member: fact.target ? fact.targetMember : fact.member,
    };
    const keyOf = (state: { id: string; member?: string }) => `${state.id}\0${state.member ?? ""}`;
    const parents = new Map<string, { id: string; member?: string } | null>([[keyOf(start), null]]);
    const queue: Array<[{ id: string; member?: string }, number]> = [[start, 0]];
    let goal: { id: string; member?: string } | null = null;
    let endpoint: HttpFact | undefined;
    let fallback = { state: start, score: -1, depth: 0 };
    while (queue.length) {
      const [state, depth] = queue.shift()!;
      const http = this.httpAt(state);
      if (http) {
        goal = state;
        endpoint = http;
        break;
      }
      const ref = this.ref(state.id, state.member);
      const score = ref ? LAYER_RANK[ref.layer] : -1;
      if (score > fallback.score) fallback = { state, score, depth };
      if (depth >= MAX_CHAIN_DEPTH) continue;
      for (const next of this.nextStates(state)) {
        const key = keyOf(next);
        if (parents.has(key)) continue;
        parents.set(key, state);
        queue.push([next, depth + 1]);
      }
    }
    const end = goal ?? fallback.state;
    const path: Array<{ id: string; member?: string }> = [];
    for (
      let current: { id: string; member?: string } | null = end;
      current;
      current = parents.get(keyOf(current)) ?? null
    )
      path.unshift(current);
    const steps = path
      .map((state) => this.ref(state.id, this.graph.files.has(state.id) ? undefined : state.member))
      .filter((ref): ref is StoryRef => ref !== null);
    const chain = steps.filter(
      (ref, position) => !(ref.kind === "module" && steps[position + 1]?.file === ref.file),
    );
    if (fact.target && chain[0]?.symbolId !== owner.symbolId) chain.unshift(owner);
    if (!fact.target && chain.length === 0) chain.push(owner);
    const endpointRef = endpoint && goal ? this.ref(goal.id, goal.member) : null;
    const story: StoryQuery = {
      id,
      mode: fact.mode,
      hook: fact.hook,
      key: fact.key,
      owner,
      chain,
      endpoint:
        endpoint && endpointRef
          ? { method: endpoint.method, url: endpoint.url, client: endpoint.client, ref: endpointRef }
          : null,
    };
    this.queries.set(id, story);
    return story;
  }
}

const describeChain = (query: StoryQuery): string => {
  const steps = query.chain.map((ref) => ref.label);
  const route = steps.length > 1 ? ` through ${steps.slice(1).join(" → ")}` : "";
  const end = query.endpoint ? `, ending in ${query.endpoint.method} ${query.endpoint.url}` : "";
  return `${query.owner.label}${query.key ? ` (${query.key})` : ""}${route}${end}`;
};

export const storyApps = (graph: CodeGraph): StoryApp[] => {
  const pages = new Map<string, Set<string>>();
  for (const fact of graph.facts) {
    if (fact.type !== "route" || fact.role !== "page") continue;
    const set = pages.get(fact.workspace) ?? new Set<string>();
    set.add(fact.path);
    pages.set(fact.workspace, set);
  }
  const single = graph.workspaces.size === 1;
  return [...graph.workspaces.values()]
    .filter((workspace) => workspace.framework && (workspace.kind === "app" || single))
    .map((workspace) => ({
      name: workspace.name,
      short: workspace.short,
      dir: workspace.dir,
      framework: workspace.framework!,
      pages: pages.get(workspace.name)?.size ?? 0,
    }))
    .sort((a, b) => b.pages - a.pages || a.short.localeCompare(b.short));
};

export const buildStory = (graph: CodeGraph, appName: string): Story | null => {
  const app = graph.workspaces.get(appName);
  if (!app?.framework) return null;
  const index = new StoryIndex(graph, app);
  const { routes: routeFacts, entry } = index.facts;

  const byPath = new Map<string, RouteFact>();
  for (const fact of routeFacts.filter((route) => route.role === "page")) {
    const existing = byPath.get(fact.path);
    if (!existing || (!existing.component && fact.component)) byPath.set(fact.path, fact);
  }
  const pageRoutes = [...byPath.values()].sort((a, b) =>
    a.path === "/" ? -1 : b.path === "/" ? 1 : a.path.localeCompare(b.path),
  );
  const layouts = routeFacts
    .filter((route) => route.role === "layout")
    .sort((a, b) => a.path.length - b.path.length);
  const pageComponents = new Set(
    pageRoutes.map((route) => route.component).filter((id): id is string => Boolean(id)),
  );
  const chapterFor = (to: string): string | null => {
    const exact = pageRoutes.find((route) => normalizePath(route.path) === normalizePath(to));
    const match = exact ?? pageRoutes.find((route) => pathMatches(to, route.path));
    return match ? chapterIdForPath(match.path) : null;
  };
  const toNav = (fact: NavigateFact): StoryNav | null => {
    const from = index.ref(fact.owner, fact.member);
    return from ? { to: fact.to, chapterId: chapterFor(fact.to), via: fact.via, from } : null;
  };
  const uniqueNavs = (navs: StoryNav[]) => {
    const seen = new Set<string>();
    return navs.filter((nav) => {
      const key = `${nav.to}\0${nav.from.symbolId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const rootLayout = layouts.find((route) => route.path === "/") ?? layouts[0];
  const entryFile = entry ? graph.files.get(entry.file) : undefined;
  const entrySymbols = entryFile ? [entryFile.id, ...entryFile.symbolIds] : [];
  const shellId = rootLayout?.component ?? null;
  const shellFile = rootLayout ? graph.files.get(rootLayout.file) : undefined;
  const shellReach = index.reach(
    [...(shellId ? [shellId] : []), ...entrySymbols, ...(shellFile?.symbolIds ?? [])],
    pageComponents,
  );
  const shellLinks = uniqueNavs(
    index
      .navigationsOf(shellReach.keys())
      .map(toNav)
      .filter((nav): nav is StoryNav => nav !== null),
  );

  const allQueries = new Map<string, StoryQuery>();
  const queryChapters = new Map<string, Set<string>>();
  const pageChapters: Array<Extract<StoryChapter, { type: "page" }>> = [];
  const arrivals = new Map<string, StoryNav[]>();

  for (const route of pageRoutes) {
    const chapterId = chapterIdForPath(route.path);
    const routeFile = graph.files.get(route.file);
    const routeSymbols = routeFile
      ? [
          routeFile.id,
          ...routeFile.symbolIds.filter((id) => !pageComponents.has(id) || id === route.component),
        ]
      : [];
    const starts = [...(route.component ? [route.component] : []), ...routeSymbols];
    const reached = index.reach(starts, new Set([...pageComponents].filter((id) => id !== route.component)));
    const order = [...reached.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id);

    const routeOnly = new Set(routeSymbols.filter((id) => id !== route.component));
    const navs = uniqueNavs(
      index
        .navigationsOf(order)
        .map(toNav)
        .filter((nav): nav is StoryNav => nav !== null),
    );
    const redirects = navs.filter(
      (nav) => routeOnly.has(nav.from.symbolId) && nav.via.toLowerCase().includes("redirect"),
    );
    const leadsTo = navs.filter((nav) => !redirects.includes(nav) && nav.chapterId !== chapterId);
    for (const nav of [...leadsTo, ...redirects])
      if (nav.chapterId)
        arrivals.set(nav.chapterId, [...(arrivals.get(nav.chapterId) ?? []), { ...nav, chapterId }]);

    const ownedQueries = index.facts.queries.filter((fact) => reached.has(fact.owner));
    const stories = ownedQueries
      .map((fact) => index.query(fact))
      .filter((query): query is StoryQuery => query !== null);
    for (const query of stories) {
      allQueries.set(query.id, query);
      queryChapters.set(query.id, (queryChapters.get(query.id) ?? new Set()).add(chapterId));
    }

    const hooks = order
      .map((id) => graph.symbols.get(id))
      .filter((symbol) => symbol?.kind === "hook")
      .slice(0, 24)
      .map((symbol) => index.ref(symbol!.id))
      .filter((ref): ref is StoryRef => ref !== null);
    const files = [
      ...new Set(order.filter((id) => index.inApp(id)).map((id) => graph.symbols.get(id)?.file ?? id)),
    ]
      .slice(0, 30)
      .map((id) => index.ref(id))
      .filter((ref): ref is StoryRef => ref !== null);
    const page = route.component ? index.ref(route.component) : null;
    const tree = route.component ? index.tree(route.component, new Set([route.component])) : [];
    const reads = stories.filter((query) => query.mode === "query");
    const writes = stories.filter((query) => query.mode === "mutation");
    const componentCount = order.filter((id) => graph.symbols.get(id)?.kind === "component").length;

    const lead: string[] = [];
    if (page) lead.push(`${route.path} is drawn by ${page.name}, in ${page.path}.`);
    else if (redirects.length)
      lead.push(
        `${route.path} has no screen of its own: it sends people straight on to ${listOf(redirects.map((nav) => nav.to))}.`,
      );
    else lead.push(`${route.path} is declared in ${routeFile?.path ?? route.file}.`);
    if (componentCount > 1)
      lead.push(
        `On the way down it renders ${plural(componentCount - 1, "component")} and calls ${plural(hooks.length, "hook")}.`,
      );
    if (reads.length)
      lead.push(
        `It reads data ${plural(reads.length, "time")}: ${listOf(reads.map((query) => query.owner.label))}.`,
      );
    if (writes.length)
      lead.push(
        `It can change data ${plural(writes.length, "way")}: ${listOf(writes.map((query) => query.owner.label))}.`,
      );
    if (!reads.length && !writes.length) lead.push("It doesn't ask for any data through a query hook.");
    if (leadsTo.length)
      lead.push(`From here people can go to ${listOf([...new Set(leadsTo.map((nav) => nav.to))])}.`);

    pageChapters.push({
      type: "page",
      id: chapterId,
      number: 0,
      title: page?.name ?? route.path,
      subtitle: route.path,
      lead,
      route: route.path,
      routeFile: routeFile ? index.ref(routeFile.id) : null,
      page,
      tree,
      hooks,
      queries: reads,
      mutations: writes,
      leadsTo,
      arrivesFrom: [],
      redirects,
      files,
    });
  }

  for (const chapter of pageChapters) {
    const fromShell = shellLinks.filter((nav) => nav.chapterId === chapter.id);
    chapter.arrivesFrom = uniqueNavs([...fromShell, ...(arrivals.get(chapter.id) ?? [])]);
    const sources = [
      ...(fromShell.length
        ? [`the shell (${listOf([...new Set(fromShell.map((nav) => nav.from.name))])})`]
        : []),
      ...new Set(
        (arrivals.get(chapter.id) ?? []).map(
          (nav) => pageChapters.find((page) => page.id === nav.chapterId)?.route ?? nav.from.name,
        ),
      ),
    ];
    if (sources.length) chapter.lead.push(`People arrive here from ${listOf(sources)}.`);
  }

  const appQueries = index.facts.queries.filter((fact) => index.inApp(fact.owner));
  for (const fact of appQueries) {
    const query = index.query(fact);
    if (query && !allQueries.has(query.id)) allQueries.set(query.id, query);
  }
  const endpoints = new Map<string, { endpoint: StoryEndpoint; chapters: Set<string> }>();
  for (const query of allQueries.values()) {
    if (!query.endpoint) continue;
    const key = `${query.endpoint.method} ${query.endpoint.url}`;
    const entryRecord = endpoints.get(key) ?? { endpoint: query.endpoint, chapters: new Set<string>() };
    for (const chapter of queryChapters.get(query.id) ?? []) entryRecord.chapters.add(chapter);
    endpoints.set(key, entryRecord);
  }
  for (const [owner, facts] of index.facts.http) {
    if (!index.inApp(owner)) continue;
    for (const fact of facts) {
      const key = `${fact.method} ${fact.url}`;
      const ref = index.ref(owner, fact.member);
      if (!endpoints.has(key) && ref)
        endpoints.set(key, {
          endpoint: { method: fact.method, url: fact.url, client: fact.client, ref },
          chapters: new Set(),
        });
    }
  }

  const reads = [...allQueries.values()].filter((query) => query.mode === "query").length;
  const writes = allQueries.size - reads;
  const framework = FRAMEWORK_LABEL[app.framework!];
  const entryRef = entryFile ? index.ref(entryFile.id) : null;
  const shellRef = shellId ? index.ref(shellId) : null;
  const entryOutline = index.outlineOf(entrySymbols);
  const shellOutline = shellId ? index.outlineOf([shellId, ...(shellFile ? [shellFile.id] : [])]) : [];
  const packages = app.dependsOn.map((name) => graph.workspaces.get(name)?.short ?? name);

  const prologueLead = [
    `${app.short} is a ${framework} app in ${app.dir || "the project root"}.`,
    entryRef
      ? `It starts in ${entryRef.path}${entry?.via.startsWith("index.html") ? ", which index.html loads" : ""}, and hands the screen to ${plural(pageRoutes.length, "page")}.`
      : `It has ${plural(pageRoutes.length, "page")}.`,
    allQueries.size
      ? `Between them the pages ask for data ${plural(reads, "time")} and change it ${plural(writes, "way")} through query hooks, reaching ${endpoints.size ? plural(endpoints.size, "HTTP endpoint") : "no HTTP endpoint: the data never leaves the browser"}.`
      : "None of the pages fetch data through a query hook.",
    packages.length ? `It borrows from ${listOf(packages, 6)}.` : "",
    "Read the chapters in order: how the app boots, the map of its pages, then each page with what it shows, what it asks for and where it leads.",
  ].filter(Boolean);

  const entryLead = [
    entryRef
      ? `${entry?.via.startsWith("index.html") ? "The browser loads index.html, which runs" : "Everything begins in"} ${entryRef.path}.`
      : "No entry file was found for this app.",
    entryOutline.length ? `It renders ${outlineText(entryOutline)}.` : "",
    shellRef && shellRef.symbolId !== entryRef?.symbolId
      ? `Every page is drawn inside ${shellRef.name} (${shellRef.path})${shellOutline.length ? `, which wraps it in ${outlineText(shellOutline)}` : ""}.`
      : "",
    shellLinks.length
      ? `The shell links to ${listOf([...new Set(shellLinks.map((nav) => nav.to))], 8)}, so those pages are always one click away.`
      : "",
  ].filter(Boolean);

  const storyRoutes: StoryRoute[] = [
    ...layouts.map((route) => ({
      path: route.path,
      role: "layout" as const,
      chapterId: null,
      page: route.component ? index.ref(route.component) : null,
      file: route.file,
      line: route.line,
    })),
    ...pageRoutes.map((route) => ({
      path: route.path,
      role: "page" as const,
      chapterId: chapterIdForPath(route.path),
      page: route.component ? index.ref(route.component) : null,
      file: route.file,
      line: route.line,
    })),
  ];
  const routeLinks = pageChapters.flatMap((chapter) =>
    [...chapter.leadsTo, ...chapter.redirects]
      .filter((nav) => nav.chapterId)
      .map((nav) => ({ from: chapter.id, to: nav.chapterId!, via: nav.via })),
  );
  const uniqueRouteLinks = [
    ...new Map(routeLinks.map((link) => [`${link.from}\0${link.to}`, link])).values(),
  ];

  const routesLead = [
    `${app.short} answers ${plural(pageRoutes.length, "URL")}${layouts.length ? ` and wraps them in ${plural(layouts.length, "layout")}` : ""}.`,
    app.framework === "next" || app.framework === "expo" || app.framework === "remix"
      ? "The routes come from the folder structure: each page file is a URL."
      : "The routes are declared in code.",
    uniqueRouteLinks.length
      ? `Pages link to each other ${plural(uniqueRouteLinks.length, "way")} besides the shell.`
      : "Pages don't link to each other directly; people move around through the shell.",
  ];

  const dataQueries = [...allQueries.values()]
    .sort((a, b) =>
      a.mode === b.mode ? a.owner.label.localeCompare(b.owner.label) : a.mode === "query" ? -1 : 1,
    )
    .map((query) => ({ query, chapters: [...(queryChapters.get(query.id) ?? [])] }));
  const dataLead = [
    `Every query hook in ${app.short}, the path each one takes, and the pages that use it.`,
    dataQueries.length
      ? `The most-used is ${dataQueries.slice().sort((a, b) => b.chapters.length - a.chapters.length)[0]!.query.owner.label}, read by ${plural(dataQueries.slice().sort((a, b) => b.chapters.length - a.chapters.length)[0]!.chapters.length, "page")}.`
      : "",
    endpoints.size
      ? `They end at ${plural(endpoints.size, "endpoint")}.`
      : "No HTTP call was found at the bottom of these chains, so the data is local: in memory, localStorage, or a mock.",
    dataQueries[0] ? `For example: ${describeChain(dataQueries[0].query)}.` : "",
  ].filter(Boolean);

  const chapters: StoryChapter[] = [
    {
      type: "prologue",
      id: "prologue",
      number: 0,
      title: app.short,
      subtitle: `${framework} · the story of this app`,
      lead: prologueLead,
      framework,
      counts: {
        pages: pageRoutes.length,
        components: app.counts.component,
        reads,
        writes,
        endpoints: endpoints.size,
      },
      packages,
    },
    {
      type: "entry",
      id: "entry",
      number: 0,
      title: "How it starts",
      subtitle: entryRef?.path ?? "entry",
      lead: entryLead,
      entry: entryRef,
      via: entry?.via ?? "",
      outline: entryOutline,
      shell: shellRef,
      shellOutline,
      shellLinks,
    },
    {
      type: "routes",
      id: "routes",
      number: 0,
      title: "The map of pages",
      subtitle: plural(pageRoutes.length, "page"),
      lead: routesLead,
      routes: storyRoutes,
      links: uniqueRouteLinks,
    },
    ...pageChapters,
    {
      type: "data",
      id: "data",
      number: 0,
      title: "Where the data comes from",
      subtitle: `${plural(dataQueries.length, "query hook")} · ${plural(endpoints.size, "endpoint")}`,
      lead: dataLead,
      queries: dataQueries,
      endpoints: [...endpoints.values()].map((record) => ({
        endpoint: record.endpoint,
        chapters: [...record.chapters],
      })),
    },
  ];
  chapters.forEach((chapter, position) => (chapter.number = position));

  return {
    app: {
      name: app.name,
      short: app.short,
      dir: app.dir,
      framework: app.framework,
      pages: pageRoutes.length,
    },
    chapters,
  };
};
