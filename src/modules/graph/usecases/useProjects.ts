import { useQuery } from "@tanstack/react-query";
import { graphService } from "../graph.service";
import { PROJECTS_QUERY_KEY } from "../graph.constants";

export function useProjects() {
  return useQuery({
    queryKey: [PROJECTS_QUERY_KEY],
    queryFn: () => graphService.projects(),
    staleTime: Infinity,
  });
}
