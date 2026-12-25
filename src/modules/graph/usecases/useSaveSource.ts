import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { graphService } from "../graph.service";
import { GRAPH_QUERY_KEY, PROJECTS_QUERY_KEY } from "../graph.constants";
import type { SaveSourceInput } from "../graph.types";

export function useSaveSource(project: string) {
  const queryClient = useQueryClient();
  const [isRefreshing, setRefreshing] = React.useState(false);
  const latest = React.useRef(0);

  const mutation = useMutation({
    mutationFn: (input: SaveSourceInput) => graphService.saveSource(project, input),
    onSuccess: () => {
      const run = ++latest.current;
      setRefreshing(true);
      graphService
        .refresh(project)
        .then(async (graph) => {
          if (run !== latest.current) return;
          queryClient.setQueryData([GRAPH_QUERY_KEY, project], graph);
          await queryClient.invalidateQueries({ queryKey: [PROJECTS_QUERY_KEY] });
        })
        .catch(() => undefined)
        .finally(() => run === latest.current && setRefreshing(false));
    },
  });

  return { ...mutation, isRefreshing };
}
