import * as React from "react";
import { graphService } from "../graph.service";
import type { CodeGraph } from "../graph.types";

export function useFolders(graph: CodeGraph | undefined, workspaceName: string | undefined) {
  return React.useMemo(
    () => (graph && workspaceName ? graphService.folders(graph, workspaceName) : []),
    [graph, workspaceName],
  );
}
