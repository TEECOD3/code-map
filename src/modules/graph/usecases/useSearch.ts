import * as React from "react";
import { graphService } from "../graph.service";
import type { CodeGraph, SearchHit } from "../graph.types";

export function useSearch(graph: CodeGraph | undefined, text: string): SearchHit[] {
  const deferred = React.useDeferredValue(text);
  return React.useMemo(() => (graph ? graphService.search(graph, deferred) : []), [graph, deferred]);
}
