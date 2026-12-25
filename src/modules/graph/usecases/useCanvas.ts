import * as React from "react";
import { graphService } from "../graph.service";
import type { CanvasModel, CodeGraph, NodeKind } from "../graph.types";

export type CanvasView =
  | { type: "overview" }
  | { type: "workspace"; name: string; folder: string; hideUnlinked: boolean }
  | { type: "focus"; symbolId: string; depth: number };

export function useCanvas(
  graph: CodeGraph | undefined,
  view: CanvasView,
  kinds: ReadonlySet<NodeKind>,
): CanvasModel | null {
  const kindsKey = [...kinds].sort().join(",");
  const viewKey = JSON.stringify(view);
  return React.useMemo(() => {
    if (!graph) return null;
    if (view.type === "workspace")
      return graphService.workspaceCanvas(graph, view.name, {
        kinds,
        folder: view.folder,
        hideUnlinked: view.hideUnlinked,
      });
    if (view.type === "focus")
      return graphService.focusCanvas(graph, view.symbolId, { kinds, depth: view.depth });
    return graphService.overviewCanvas(graph);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, viewKey, kindsKey]);
}
