import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { graphService } from "../graph.service";
import { GRAPH_QUERY_KEY, PROJECTS_QUERY_KEY } from "../graph.constants";
import type { ImportProgress } from "../graph.types";

export function useRescan(project: string) {
  const queryClient = useQueryClient();
  const [progress, setProgress] = React.useState<ImportProgress | null>(null);
  const mutation = useMutation({
    mutationFn: () => graphService.rescan(project, setProgress),
    onSuccess: async (graph) => {
      queryClient.setQueryData([GRAPH_QUERY_KEY, project], graph);
      await queryClient.invalidateQueries({ queryKey: [PROJECTS_QUERY_KEY] });
    },
    onSettled: () => setProgress(null),
  });
  return { ...mutation, progress };
}
