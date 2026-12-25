import type { SourceFile } from "../../graph.types";

export interface Draft {
  text: string;
  base: SourceFile;
}

const drafts = new Map<string, Draft>();
const keyOf = (project: string, file: string): string => `${project}\u0000${file}`;

const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
  if (!drafts.size) return;
  event.preventDefault();
};

if (typeof window !== "undefined") window.addEventListener("beforeunload", warnBeforeLeaving);

export const draftStore = {
  get: (project: string, file: string): Draft | undefined => drafts.get(keyOf(project, file)),
  set: (project: string, file: string, draft: Draft): void => void drafts.set(keyOf(project, file), draft),
  clear: (project: string, file: string): void => void drafts.delete(keyOf(project, file)),
};
