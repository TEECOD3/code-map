import * as React from "react";

const PATHS = { HOME: "/", MAP: "/map" } as const;

export const AUTHOR = { NAME: "Temitope David", PORTFOLIO: "https://www.temitopedavid.xyz/" } as const;

export interface MapLocation {
  path: string;
  project?: string;
  ws?: string;
  focus?: string;
  depth: number;
  folder: string;
  story?: string;
  chapter?: string;
}

const DEFAULT_DEPTH = 1;

const mapHref = (params: Record<string, string>): string => {
  const query = new URLSearchParams(params).toString();
  return query ? `${PATHS.MAP}?${query}` : PATHS.MAP;
};

export const ROUTES = {
  HOME: PATHS.HOME,
  OVERVIEW: PATHS.MAP,
  WORKSPACE: (name: string, folder = "all") => mapHref({ ws: name, ...(folder !== "all" ? { folder } : {}) }),
  STORY: (app = "", chapter?: string) => mapHref({ story: app, ...(chapter ? { chapter } : {}) }),
  FOCUS: (symbolId: string, depth = DEFAULT_DEPTH) =>
    mapHref({ focus: symbolId, ...(depth !== DEFAULT_DEPTH ? { depth: String(depth) } : {}) }),
} as const;

export const isMapPath = (path: string): boolean => path.replace(/\/+$/, "") === PATHS.MAP;

const read = (): MapLocation => {
  const params = new URLSearchParams(window.location.search);
  const depth = Number(params.get("depth"));
  return {
    path: window.location.pathname,
    project: params.get("project") ?? undefined,
    ws: params.get("ws") ?? undefined,
    focus: params.get("focus") ?? undefined,
    depth: depth >= 1 && depth <= 3 ? depth : DEFAULT_DEPTH,
    folder: params.get("folder") ?? "all",
    story: params.get("story") ?? undefined,
    chapter: params.get("chapter") ?? undefined,
  };
};

let current = read();
const listeners = new Set<() => void>();

const refresh = () => {
  current = read();
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  if (!listeners.size) window.addEventListener("popstate", refresh);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("popstate", refresh);
  };
};

export type ProjectChange = string | null | undefined;

export const navigate = (href: string, replace = false, project?: ProjectChange): void => {
  const url = new URL(href, window.location.origin);
  const open = new URLSearchParams(window.location.search).get("project");
  const next = project === undefined ? open : project;
  if (next && isMapPath(url.pathname)) url.searchParams.set("project", next);
  const target = url.pathname + url.search;
  if (replace) window.history.replaceState(null, "", target);
  else window.history.pushState(null, "", target);
  refresh();
};

export const useMapLocation = (): MapLocation => React.useSyncExternalStore(subscribe, () => current);

export const editorHref = (root: string, file: string, line: number): string =>
  `vscode://file${root}/${file}${line > 0 ? `:${line}` : ""}`;
