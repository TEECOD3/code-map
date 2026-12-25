import * as React from "react";
import { LoaderIcon } from "teecode-ui/icons";
import type { CodeGraph } from "../graph.types";
import { useCodeTargets } from "../usecases/useCodeTargets";
import { useSource } from "../usecases/useSource";

const SourceEditor = React.lazy(() => import("./editor/SourceEditor"));

function LoadingFile() {
  return (
    <div className="flex flex-1 items-center justify-center gap-2 text-[13px] text-[var(--map-muted)]">
      <LoaderIcon className="size-4 animate-spin" /> Loading the file…
    </div>
  );
}

export function CodeView({
  graph,
  project,
  fileId,
  range,
  currentId,
  onPick,
}: {
  graph: CodeGraph;
  project: string;
  fileId: string;
  range?: { start: number; end: number };
  currentId?: string;
  onPick: (id: string) => void;
}) {
  const { data, isLoading, error } = useSource(project, fileId, graph.generatedAt);
  const targets = useCodeTargets(graph, fileId);

  if (isLoading) return <LoadingFile />;
  if (error || !data)
    return (
      <p className="p-5 text-[13px] text-[var(--map-muted)]">
        {error instanceof Error ? error.message : "Couldn't load the file."}
      </p>
    );

  return (
    <>
      {data.truncated ? (
        <p className="border-b border-[var(--map-line)] px-5 py-2 text-[12px] text-[var(--map-muted)]">
          This file is long, so only the start is shown. Open it in your editor for the rest.
        </p>
      ) : null}
      <React.Suspense fallback={<LoadingFile />}>
        <SourceEditor
          key={`${project}\u0000${fileId}`}
          project={project}
          source={data}
          range={range}
          currentId={currentId}
          targets={targets}
          onPick={onPick}
        />
      </React.Suspense>
    </>
  );
}
