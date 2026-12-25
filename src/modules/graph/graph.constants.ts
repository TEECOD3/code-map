import type { NodeKind, StoryLayer } from "./graph.types";

export const LOCAL_PROJECT = "local";
export const SAMPLE_PROJECT = "sample";
export const HAS_LOCAL_PROJECT = __LOCAL_PROJECT__;
export const DEFAULT_PROJECT = HAS_LOCAL_PROJECT ? LOCAL_PROJECT : SAMPLE_PROJECT;

export const SAMPLE = {
  NAME: "avion",
  TITLE: "Avion",
  REPOSITORY: "https://github.com/TEECOD3/Avion",
  FILE: "/samples/avion.json",
} as const;

export const GRAPH_QUERY_KEY = "code-graph";
export const SOURCE_QUERY_KEY = "code-source";
export const PROJECTS_QUERY_KEY = "code-projects";

export const NODE_KINDS: ReadonlyArray<NodeKind> = [
  "component",
  "hook",
  "function",
  "object",
  "class",
  "value",
  "module",
];

export const DEFAULT_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  "component",
  "hook",
  "function",
  "object",
  "class",
  "module",
]);

export const KIND_LABEL: Record<NodeKind, string> = {
  component: "component",
  hook: "hook",
  function: "function",
  object: "service",
  class: "class",
  value: "value",
  module: "module",
};

export const KIND_PLURAL: Record<NodeKind, string> = {
  component: "Components",
  hook: "Hooks",
  function: "Functions",
  object: "Services",
  class: "Classes",
  value: "Values",
  module: "Top-level code",
};

export const KIND_COLOR: Record<NodeKind, string> = {
  component: "var(--map-kind-component)",
  hook: "var(--map-kind-hook)",
  function: "var(--map-kind-function)",
  object: "var(--map-kind-object)",
  class: "var(--map-kind-class)",
  value: "var(--map-kind-value)",
  module: "var(--map-kind-module)",
};

export const DEPTH_OPTIONS = [1, 2, 3] as const;

export const CARD_WIDTH = 300;
export const CARD_HEADER = 48;
export const CARD_ROW = 32;
export const CARD_PADDING = 6;
export const MAX_ROWS = 28;
export const MAX_NEIGHBOURS = 20;
export const MAX_FOCUS_SYMBOLS = 140;

export const OUT = ":out";
export const IN = ":in";
export const CARD_HANDLE = "card";

export const PANEL_WIDTH = { links: 360, code: 820 } as const;

export const STORY_LAYER_LABEL: Record<StoryLayer, string> = {
  route: "route",
  page: "page",
  component: "component",
  hook: "hook",
  service: "service",
  repository: "repository",
  adapter: "adapter",
  transformer: "transformer",
  code: "code",
  shared: "shared",
};

export const STORY_LAYER_COLOR: Record<StoryLayer, string> = {
  route: "var(--map-kind-module)",
  page: "var(--map-kind-component)",
  component: "var(--map-kind-component)",
  hook: "var(--map-kind-hook)",
  service: "var(--map-kind-object)",
  repository: "var(--map-kind-class)",
  adapter: "var(--map-kind-module)",
  transformer: "var(--map-kind-function)",
  code: "var(--map-kind-function)",
  shared: "var(--map-kind-value)",
};

export const STORY_CODE_WIDTH = 640;
