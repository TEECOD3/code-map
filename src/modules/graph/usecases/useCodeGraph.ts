import { useQuery } from "@tanstack/react-query";
import { graphService } from "../graph.service";
import { GRAPH_QUERY_KEY } from "../graph.constants";

export function useCodeGraph(project: string) {
  return useQuery({
    queryKey: [GRAPH_QUERY_KEY, project],
    queryFn: () => graphService.load(project),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
}
