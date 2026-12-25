import type { ApiCodeGraph, FolderInput, Project } from "./graph.types";

interface StoredProject {
  project: Project;
  files: ReadonlyMap<string, string>;
  graph: ApiCodeGraph;
  input?: FolderInput;
}

const store = new Map<string, StoredProject>();

export const projectStore = {
  save: (entry: StoredProject): void => void store.set(entry.project.id, entry),
  get: (id: string): StoredProject | undefined => store.get(id),
  update: (id: string, change: (entry: StoredProject) => StoredProject): void => {
    const entry = store.get(id);
    if (entry) store.set(id, change(entry));
  },
  list: (): Project[] =>
    [...store.values()]
      .map((entry) => entry.project)
      .filter((project) => project.source === "folder")
      .sort((a, b) => (b.importedAt ?? "").localeCompare(a.importedAt ?? "")),
};
