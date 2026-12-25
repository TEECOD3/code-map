import * as React from "react";
import { graphService } from "../graph.service";
import type { CodeGraph, Story, StoryApp } from "../graph.types";

export function useStoryApps(graph: CodeGraph | undefined): StoryApp[] {
  return React.useMemo(() => (graph ? graphService.storyApps(graph) : []), [graph]);
}

export function useStory(graph: CodeGraph | undefined, app: string | undefined): Story | null {
  return React.useMemo(() => (graph && app ? graphService.story(graph, app) : null), [graph, app]);
}
