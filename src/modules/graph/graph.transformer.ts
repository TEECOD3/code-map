import type {
  ApiCodeGraph,
  CodeFile,
  CodeGraph,
  CodeSymbol,
  KindCounts,
  Link,
  Workspace,
  WorkspaceLink,
} from "./graph.types";

const emptyCounts = (): KindCounts => ({
  component: 0,
  hook: 0,
  function: 0,
  object: 0,
  class: 0,
  value: 0,
  module: 0,
});

const shortName = (name: string): string => name.replace(/^@[^/]+\//, "");

const folderOf = (path: string): string => {
  const parts = path
    .replace(/^src\//, "")
    .split("/")
    .slice(0, -1);
  return parts.slice(0, 2).join("/") || "(root)";
};

const push = <T>(map: Map<string, T[]>, key: string, value: T) => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

export const toCodeGraph = (api: ApiCodeGraph): CodeGraph => {
  const workspaces = new Map<string, Workspace>();
  for (const workspace of api.workspaces)
    workspaces.set(workspace.name, {
      ...workspace,
      short: shortName(workspace.name),
      fileIds: [],
      counts: emptyCounts(),
    });

  const files = new Map<string, CodeFile>();
  for (const file of api.files) {
    const workspace = workspaces.get(file.workspace);
    if (!workspace) continue;
    const path = workspace.dir ? file.id.slice(workspace.dir.length + 1) : file.id;
    files.set(file.id, {
      ...file,
      path,
      name: path.split("/").pop() ?? path,
      folder: folderOf(path),
      symbolIds: [],
    });
    workspace.fileIds.push(file.id);
  }

  const symbols = new Map<string, CodeSymbol>();
  const addSymbol = (symbol: CodeSymbol) => {
    const file = files.get(symbol.file);
    const workspace = workspaces.get(symbol.workspace);
    if (!file || !workspace) return;
    symbols.set(symbol.id, symbol);
    file.symbolIds.push(symbol.id);
    workspace.counts[symbol.kind] += 1;
  };
  for (const symbol of api.symbols) {
    const file = files.get(symbol.file);
    if (file) addSymbol({ ...symbol, workspace: file.workspace });
  }

  const ensureModule = (fileId: string) => {
    const file = files.get(fileId);
    if (file && !symbols.has(fileId))
      addSymbol({
        id: fileId,
        file: fileId,
        workspace: file.workspace,
        name: "(top level)",
        kind: "module",
        exported: false,
        line: 0,
        endLine: 0,
      });
  };

  const outgoing = new Map<string, Link[]>();
  const incoming = new Map<string, Link[]>();
  const crossWorkspace = new Map<string, WorkspaceLink>();
  let linkCount = 0;
  for (const raw of api.links) {
    if (files.has(raw.from)) ensureModule(raw.from);
    if (files.has(raw.to)) ensureModule(raw.to);
    const from = symbols.get(raw.from);
    const to = symbols.get(raw.to);
    if (!from || !to) continue;
    const link: Link = { ...raw, members: raw.members ?? [] };
    push(outgoing, link.from, link);
    push(incoming, link.to, link);
    linkCount += 1;
    if (from.workspace !== to.workspace) {
      const key = `${from.workspace}\0${to.workspace}`;
      const existing = crossWorkspace.get(key);
      if (existing) existing.count += link.count;
      else crossWorkspace.set(key, { from: from.workspace, to: to.workspace, count: link.count });
    }
  }

  for (const file of files.values())
    file.symbolIds.sort((a, b) => (symbols.get(a)?.line ?? 0) - (symbols.get(b)?.line ?? 0));
  for (const list of [...outgoing.values(), ...incoming.values()]) list.sort((a, b) => b.count - a.count);

  return {
    root: api.root,
    generatedAt: api.generatedAt,
    durationMs: api.durationMs,
    workspaces,
    files,
    symbols,
    outgoing,
    incoming,
    workspaceLinks: [...crossWorkspace.values()],
    linkCount,
    facts: api.facts ?? [],
  };
};
