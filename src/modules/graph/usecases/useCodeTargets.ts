import * as React from "react";
import { graphService } from "../graph.service";
import type { CodeGraph } from "../graph.types";

export function useCodeTargets(
  graph: CodeGraph | undefined,
  file: string | null,
): ReadonlyMap<string, string> {
  return React.useMemo(
    () => (graph && file ? graphService.codeTargets(graph, file) : new Map<string, string>()),
    [graph, file],
  );
}
