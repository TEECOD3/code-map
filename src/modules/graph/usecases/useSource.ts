import { useQuery } from "@tanstack/react-query";
import { graphService } from "../graph.service";
import { SOURCE_QUERY_KEY } from "../graph.constants";

export function useSource(project: string, file: string | null, scannedAt: string | undefined) {
  return useQuery({
    queryKey: [SOURCE_QUERY_KEY, project, file, scannedAt],
    queryFn: () => graphService.source(project, file!),
    enabled: Boolean(file),
    staleTime: Infinity,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === file ? previous : undefined,
  });
}
