import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { graphService } from "../graph.service";
import { GRAPH_QUERY_KEY, PROJECTS_QUERY_KEY } from "../graph.constants";
import type { FolderInput, ImportProgress } from "../graph.types";

export function useImportFolder() {
  const queryClient = useQueryClient();
  const [progress, setProgress] = React.useState<ImportProgress | null>(null);
  const mutation = useMutation({
    mutationFn: (input: FolderInput) => graphService.importFolder(input, setProgress),
    onMutate: () => setProgress({ phase: "reading", files: 0 }),
    onSuccess: async (project) => {
      await queryClient.invalidateQueries({ queryKey: [PROJECTS_QUERY_KEY] });
      await queryClient.invalidateQueries({ queryKey: [GRAPH_QUERY_KEY, project.id] });
    },
    onSettled: () => setProgress(null),
  });
  return { ...mutation, progress };
}
