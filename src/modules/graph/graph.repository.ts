import {
  ProjectNotLoadedError,
  fetchGraph,
  fetchSource,
  postSource,
  readLocalFolder,
  scanInWorker,
} from "./graph.adapter";
import { LOCAL_PROJECT } from "./graph.constants";
import { projectStore } from "./graph.projects";
import { toCodeGraph } from "./graph.transformer";
import type {
  CodeGraph,
  FolderInput,
  ImportProgress,
  Project,
  SavedSource,
  SaveSourceInput,
  SourceFile,
} from "./graph.types";

export interface IGraphRepository {
  get(project: string, fresh?: boolean): Promise<CodeGraph>;
  source(project: string, file: string): Promise<SourceFile>;
  save(project: string, input: SaveSourceInput): Promise<SavedSource>;
  refresh(project: string): Promise<CodeGraph>;
  importFolder(
    input: FolderInput,
    onProgress: (progress: ImportProgress) => void,
    replaceId?: string,
  ): Promise<Project>;
  projects(): Project[];
  folderInput(project: string): FolderInput | undefined;
}

const newId = (): string => Math.random().toString(36).slice(2, 10);

export const graphRepository: IGraphRepository = {
  get: async (project, fresh = false) => toCodeGraph(await fetchGraph(project, fresh)),

  source: (project, file) => fetchSource(project, file),

  save: async (project, input) => {
    const saved = await postSource(project, input);
    projectStore.update(project, (entry) => ({
      ...entry,
      files: new Map(entry.files).set(saved.file, saved.text),
    }));
    return saved;
  },

  refresh: async (project) => {
    if (project === LOCAL_PROJECT) return toCodeGraph(await fetchGraph(project, true));
    const stored = projectStore.get(project);
    if (!stored) throw new ProjectNotLoadedError();
    const graph = await scanInWorker(stored.graph.root, [...stored.files]);
    projectStore.update(project, (entry) => ({
      ...entry,
      graph,
      project: { ...entry.project, files: graph.files.length },
    }));
    return toCodeGraph(graph);
  },

  importFolder: async (input, onProgress, replaceId) => {
    const read = await readLocalFolder(input, (files) => onProgress({ phase: "reading", files }));
    const sources = read.files.filter(([path]) => /\.(m?[jt]sx?)$/.test(path));
    if (!sources.length) throw new Error(`No TypeScript or JavaScript files were found in “${read.name}”.`);
    onProgress({ phase: "scanning", files: read.files.length });
    const graph = await scanInWorker(`/${read.name}`, read.files);
    const project: Project = {
      id: replaceId ?? newId(),
      name: read.name,
      source: "folder",
      files: graph.files.length,
      importedAt: new Date().toISOString(),
      reopenable: input.type === "handle",
    };
    projectStore.save({
      project,
      files: new Map(read.files),
      graph,
      input: input.type === "handle" ? input : undefined,
    });
    return project;
  },

  projects: () => projectStore.list(),

  folderInput: (project) => (project === LOCAL_PROJECT ? undefined : projectStore.get(project)?.input),
};
