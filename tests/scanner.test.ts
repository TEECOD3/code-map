import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fileRoute, tanstackRoute } from "../scanner/frontend";
import { createMemoryHost } from "../scanner/memory-host";
import { scanRepository } from "../scanner/scan";
import { LEFT_CARDS, RIGHT_CARDS } from "../src/features/landing/hero.constants";
import { STARTING_POINTS } from "../src/features/landing/landing.constants";

const scan = (files: Record<string, string>) =>
  scanRepository(createMemoryHost("/demo", Object.entries(files)), "/demo");

describe("fileRoute", () => {
  it.each([
    ["app/page.tsx", "/"],
    ["app/(shop)/product/[id]/page.tsx", "/product/:id"],
    ["src/app/docs/[...slug]/page.tsx", "/docs/*slug"],
    ["pages/about.tsx", "/about"],
  ])("reads %s as %s", (file, path) => {
    expect(fileRoute("next", file)).toEqual({ path, role: "page" });
  });

  it.each(["app/@modal/(.)profile/page.tsx", "app/@modal/profile/page.tsx", "app/(..)photo/page.tsx"])(
    "does not count the slot %s as a page",
    (file) => {
      expect(fileRoute("next", file)).toBeNull();
    },
  );

  it("reads TanStack route ids", () => {
    expect(tanstackRoute("/_app/orders/$id").path).toBe("/orders/:id");
  });
});

describe("scanRepository", () => {
  it("links a component to the hook and component it uses through an alias and a barrel", () => {
    const graph = scan({
      "package.json": JSON.stringify({ name: "demo", dependencies: { react: "19", vite: "8" } }),
      "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } } }),
      "src/hooks/useCart.ts": "export function useCart() { return 1; }",
      "src/ui/Button.tsx": "export function Button() { return <button />; }",
      "src/ui/index.ts": 'export * from "./Button";',
      "src/App.tsx":
        'import { Button } from "@/ui"; import { useCart } from "./hooks/useCart"; export function App() { useCart(); return <Button />; }',
    });
    const links = graph.links.map((link) => `${link.from}>${link.to}`);
    expect(links).toContain("src/App.tsx#App>src/hooks/useCart.ts#useCart");
    expect(links).toContain("src/App.tsx#App>src/ui/Button.tsx#Button");
  });

  it("finds each package in a pnpm monorepo and the links between them", () => {
    const graph = scan({
      "package.json": JSON.stringify({ name: "root" }),
      "pnpm-workspace.yaml": 'packages:\n  - "apps/*"\n  - "packages/*"\n',
      "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { "@demo/ui": "workspace:*" } }),
      "apps/web/src/main.tsx": 'import { Card } from "@demo/ui"; export const Main = () => <Card />;',
      "packages/ui/package.json": JSON.stringify({ name: "@demo/ui", main: "./src/index.ts" }),
      "packages/ui/src/index.ts": "export const Card = () => null;",
    });
    expect(graph.workspaces.map((workspace) => workspace.name).sort()).toEqual(["@demo/ui", "web"]);
    expect(
      graph.links.some((link) => link.from.startsWith("apps/web") && link.to.startsWith("packages/ui")),
    ).toBe(true);
  });
});

describe("the sample", () => {
  const text = readFileSync(new URL("../public/samples/avion.json", import.meta.url), "utf8");
  const { graph, files } = JSON.parse(text) as {
    graph: ReturnType<typeof scan>;
    files: Array<[string, string]>;
  };

  it("holds the source of every file on the map and no path from this computer", () => {
    const names = new Set(files.map(([name]) => name));
    expect(graph.files.every((file) => names.has(file.id))).toBe(true);
    expect(text).not.toMatch(/\/Users\/|\/home\//);
  });

  it("has every name the landing page links to", () => {
    const ids = new Set(graph.symbols.map((symbol) => symbol.id));
    const linked = [...LEFT_CARDS, ...RIGHT_CARDS].flatMap((card) => card.rows.map((row) => row.id));
    expect([...linked, ...STARTING_POINTS.map((point) => point.id)].filter((id) => !ids.has(id))).toEqual([]);
  });

  it("matches what the scanner makes of it today", () => {
    const fresh = scanRepository(createMemoryHost("/avion", files), "/avion");
    expect(fresh.links).toEqual(graph.links);
    expect(fresh.facts).toEqual(graph.facts);
  });
});
