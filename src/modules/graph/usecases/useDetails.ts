import * as React from "react";
import { graphService } from "../graph.service";
import type { CodeGraph, FileDetails, Selection, SymbolDetails, WorkspaceDetails } from "../graph.types";

export type Details =
  | { type: "symbol"; value: SymbolDetails }
  | { type: "file"; value: FileDetails }
  | { type: "workspace"; value: WorkspaceDetails };

export function useDetails(graph: CodeGraph | undefined, selection: Selection | null): Details | null {
  return React.useMemo(() => {
    if (!graph || !selection) return null;
    if (selection.type === "symbol") {
      const value = graphService.symbolDetails(graph, selection.id);
      return value ? { type: "symbol", value } : null;
    }
    if (selection.type === "file") {
      const value = graphService.fileDetails(graph, selection.id);
      return value ? { type: "file", value } : null;
    }
    const value = graphService.workspaceDetails(graph, selection.id);
    return value ? { type: "workspace", value } : null;
  }, [graph, selection]);
}
