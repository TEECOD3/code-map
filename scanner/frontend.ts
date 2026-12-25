import ts from "typescript";
import type { Framework, OutlineNode } from "../src/modules/graph/graph.types.ts";

export const detectFramework = (deps: Readonly<Record<string, string>>): Framework | null => {
  const has = (name: string) => name in deps;
  if (has("next")) return "next";
  if (has("expo-router")) return "expo";
  if (has("@remix-run/react") || has("@react-router/dev")) return "remix";
  if (has("@tanstack/react-router")) return "tanstack";
  if (has("react-router-dom") || has("react-router")) return "react-router";
  if (has("react-scripts")) return "cra";
  if (has("vite") && (has("react") || has("react-dom"))) return "vite";
  if (has("react-dom") || has("react-native")) return "react";
  return null;
};

export const QUERY_HOOKS = new Set([
  "useQuery",
  "useSuspenseQuery",
  "useInfiniteQuery",
  "useSuspenseInfiniteQuery",
  "useQueries",
  "useSWR",
  "useSWRInfinite",
  "useMutation",
  "useSWRMutation",
]);

export const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete", "head", "options", "request"]);

export const HTTP_CLIENT =
  /(^|\.)(axios|api|apiClient|client|http|httpClient|request|instance|fetcher|ky|\$fetch|ofetch)$/i;

export const FETCH_CALLS = new Set(["fetch", "$fetch", "ofetch", "ky"]);

export const NAVIGATE_CALL =
  /^(navigate|router\.(push|replace|navigate)|history\.(push|replace)|navigation\.navigate|redirect|permanentRedirect)$/;

export const ROUTER_FACTORIES = new Set([
  "createBrowserRouter",
  "createHashRouter",
  "createMemoryRouter",
  "useRoutes",
  "createRoutesFromElements",
]);

export const isLinkTag = (tag: string): boolean =>
  tag === "a" || tag === "Navigate" || tag === "Redirect" || /Link$/.test(tag);

export const isInternalPath = (value: string): boolean => value.startsWith("/") && !value.startsWith("//");

export const joinRoutePath = (parent: string, child: string): string => {
  if (child.startsWith("/")) return child;
  const joined = `${parent.replace(/\/$/, "")}/${child}`;
  return joined === "" ? "/" : joined.replace(/\/{2,}/g, "/");
};

const isSlotSegment = (segment: string): boolean => segment.startsWith("@") || /^\(\.{1,3}\)/.test(segment);

const segmentFor = (segment: string): string | null => {
  if (/^\(.*\)$/.test(segment) || segment.startsWith("@") || segment.startsWith("_")) return null;
  const catchAll = segment.match(/^\[\[?\.\.\.(.+?)\]?\]$/);
  if (catchAll) return `*${catchAll[1]}`;
  const param = segment.match(/^\[(.+)\]$/);
  if (param) return `:${param[1]}`;
  return segment;
};

const toPath = (segments: string[]): string => {
  const kept = segments
    .map(segmentFor)
    .filter((segment): segment is string => segment !== null && segment !== "index");
  return `/${kept.join("/")}`;
};

export const fileRoute = (
  framework: Framework | null | undefined,
  relPath: string,
): { path: string; role: "page" | "layout" } | null => {
  const rel = relPath.replace(/^src\//, "");
  const name = rel.split("/").pop() ?? "";
  const stem = name.replace(/\.[cm]?[tj]sx?$/, "");
  if (framework === "next") {
    if (rel.startsWith("app/")) {
      const folders = rel.split("/").slice(1, -1);
      if (folders.some(isSlotSegment)) return null;
      if (stem === "page") return { path: toPath(folders), role: "page" };
      if (stem === "layout") return { path: toPath(folders), role: "layout" };
      return null;
    }
    if (rel.startsWith("pages/") && !rel.startsWith("pages/api/") && !/^_(app|document|error)$/.test(stem)) {
      return { path: toPath([...rel.split("/").slice(1, -1), stem]), role: "page" };
    }
    return null;
  }
  if (framework === "expo" && rel.startsWith("app/")) {
    if (stem.startsWith("+")) return null;
    if (stem === "_layout") return { path: toPath(rel.split("/").slice(1, -1)), role: "layout" };
    return { path: toPath([...rel.split("/").slice(1, -1), stem]), role: "page" };
  }
  if (framework === "remix" && rel.startsWith("app/routes/")) {
    const flat = rel
      .slice("app/routes/".length)
      .replace(/\/route\.[cm]?[tj]sx?$/, "")
      .replace(/\.[cm]?[tj]sx?$/, "");
    const segments = flat
      .split(".")
      .map((segment) => (segment.startsWith("$") ? `:${segment.slice(1) || "splat"}` : segment));
    return { path: toPath(segments.filter((segment) => segment !== "_index")), role: "page" };
  }
  return null;
};

export const entryCandidates = (framework: Framework | null | undefined): string[] => {
  const ext = (stem: string) => ["tsx", "ts", "jsx", "js"].map((extension) => `${stem}.${extension}`);
  if (framework === "next")
    return [...ext("app/layout"), ...ext("src/app/layout"), ...ext("pages/_app"), ...ext("src/pages/_app")];
  if (framework === "expo") return [...ext("app/_layout"), ...ext("src/app/_layout"), ...ext("App")];
  if (framework === "remix") return [...ext("app/root")];
  return [
    ...ext("src/main"),
    ...ext("src/index"),
    ...ext("main"),
    ...ext("index"),
    ...ext("src/App"),
    ...ext("App"),
  ];
};

export const scriptFromHtml = (html: string): string | null => {
  const match =
    html.match(/<script[^>]*type=["']module["'][^>]*src=["']([^"']+)["']/i) ??
    html.match(/<script[^>]*src=["']([^"']+\.[cm]?[tj]sx?)["']/i);
  return match?.[1] ?? null;
};

const tagName = (node: ts.JsxOpeningElement | ts.JsxSelfClosingElement): string => node.tagName.getText();

const isComponentTag = (name: string): boolean => /^[A-Z]/.test(name) || name.includes(".");

export const outlineOf = (node: ts.Node, maxDepth = 7, maxChildren = 10): OutlineNode[] => {
  const walk = (current: ts.Node, depth: number): OutlineNode[] => {
    if (depth > maxDepth) return [];
    const found: OutlineNode[] = [];
    const visit = (child: ts.Node) => {
      if (found.length >= maxChildren) return;
      if (ts.isJsxElement(child)) {
        const name = tagName(child.openingElement);
        const inner = child.children.flatMap((grandchild) => walk(grandchild, depth + 1));
        const attributeTrees = child.openingElement.attributes.properties.flatMap((attribute) =>
          ts.isJsxAttribute(attribute) && attribute.initializer ? walk(attribute.initializer, depth + 1) : [],
        );
        if (isComponentTag(name))
          found.push({ name, children: [...attributeTrees, ...inner].slice(0, maxChildren) });
        else found.push(...attributeTrees, ...inner);
        return;
      }
      if (ts.isJsxSelfClosingElement(child)) {
        const name = tagName(child);
        const attributeTrees = child.attributes.properties.flatMap((attribute) =>
          ts.isJsxAttribute(attribute) && attribute.initializer ? walk(attribute.initializer, depth + 1) : [],
        );
        if (isComponentTag(name)) found.push({ name, children: attributeTrees.slice(0, maxChildren) });
        else found.push(...attributeTrees);
        return;
      }
      if (ts.isJsxFragment(child)) {
        child.children.forEach(visit);
        return;
      }
      ts.forEachChild(child, visit);
    };
    if (ts.isJsxElement(current) || ts.isJsxSelfClosingElement(current) || ts.isJsxFragment(current))
      visit(current);
    else ts.forEachChild(current, visit);
    return found;
  };
  return walk(node, 0);
};

export const objectProperty = (
  object: ts.ObjectLiteralExpression,
  name: string,
): ts.Expression | undefined => {
  for (const property of object.properties) {
    if (ts.isPropertyAssignment(property) && property.name.getText().replace(/["']/g, "") === name)
      return property.initializer;
    if (ts.isShorthandPropertyAssignment(property) && property.name.text === name) return property.name;
    if (ts.isMethodDeclaration(property) && property.name.getText() === name)
      return property as unknown as ts.Expression;
  }
  return undefined;
};

export const unwrapExpression = (node: ts.Expression): ts.Expression => {
  let current = node;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isNonNullExpression(current) ||
    ts.isTypeAssertionExpression(current)
  )
    current = current.expression;
  return current;
};

export const clip = (text: string, max = 90): string => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

export const tanstackRoute = (id: string): { path: string; role: "page" | "layout" } => {
  const segments = id.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? "";
  const kept = segments
    .filter((segment) => !segment.startsWith("_") && !/^\(.*\)$/.test(segment))
    .map((segment) => (segment === "$" ? "*" : segment.startsWith("$") ? `:${segment.slice(1)}` : segment));
  return { path: `/${kept.join("/")}`, role: last.startsWith("_") && !id.endsWith("/") ? "layout" : "page" };
};
