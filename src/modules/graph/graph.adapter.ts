import { SaveConflictError } from "./graph.errors";
import { readFolder, readFolderFile, writeFolderFile } from "./graph.folder";
import { projectStore } from "./graph.projects";
import { LOCAL_PROJECT, SAMPLE, SAMPLE_PROJECT } from "./graph.constants";
import type {
  ApiCodeGraph,
  ApiSample,
  FolderInput,
  FolderRead,
  SavedSource,
  SaveSourceInput,
  SourceFile,
} from "./graph.types";

const ENDPOINTS = {
  GRAPH: "/api/graph",
  SOURCE: (file: string) => `/api/source?file=${encodeURIComponent(file)}`,
  SAVE: "/api/source",
} as const;

const failure = async (response: Response, fallback: string): Promise<Error> => {
  const body = (await response.json().catch(() => null)) as { message?: string } | null;
  return new Error(body?.message ?? `${fallback} (${response.status})`);
};

export class ProjectNotLoadedError extends Error {
  constructor() {
    super("This project isn't open in this tab any more.");
  }
}

let sampleRequest: Promise<void> | null = null;

const requestSample = async (): Promise<void> => {
  const response = await fetch(SAMPLE.FILE);
  if (!response.ok) throw await failure(response, "Couldn't load the sample project");
  const { graph, files } = (await response.json()) as ApiSample;
  projectStore.save({
    project: {
      id: SAMPLE_PROJECT,
      name: SAMPLE.NAME,
      source: "sample",
      files: graph.files.length,
      reopenable: false,
    },
    files: new Map(files),
    graph,
  });
};

const openSample = async (): Promise<void> => {
  if (projectStore.get(SAMPLE_PROJECT)) return;
  sampleRequest ??= requestSample().finally(() => {
    sampleRequest = null;
  });
  await sampleRequest;
};

export const fetchGraph = async (project: string, fresh = false): Promise<ApiCodeGraph> => {
  if (project === SAMPLE_PROJECT) await openSample();
  if (project !== LOCAL_PROJECT) {
    const stored = projectStore.get(project);
    if (!stored) throw new ProjectNotLoadedError();
    return stored.graph;
  }
  const response = await fetch(fresh ? `${ENDPOINTS.GRAPH}?fresh=1` : ENDPOINTS.GRAPH);
  if (!response.ok) throw await failure(response, "The scan failed");
  return (await response.json()) as ApiCodeGraph;
};

const DEV_ONLY = "Saving only works while Code Map runs with “pnpm local”.";
const SAMPLE_NOTE = "Try an edit. It stays in this tab.";
const DROPPED_FOLDER =
  "This folder was dropped in, so the browser can't write to it. Open it again with “Choose folder” to edit it.";

export const fetchSource = async (project: string, file: string): Promise<SourceFile> => {
  if (project !== LOCAL_PROJECT) {
    const stored = projectStore.get(project);
    const text = stored?.files.get(file);
    if (text === undefined) throw new Error("That file isn't in this project.");
    if (stored?.project.source === "sample")
      return { file, text, truncated: false, writable: true, saveNote: SAMPLE_NOTE };
    const writable = stored?.input?.type === "handle";
    return { file, text, truncated: false, writable, readOnlyReason: writable ? undefined : DROPPED_FOLDER };
  }
  const response = await fetch(ENDPOINTS.SOURCE(file));
  if (!response.ok) throw await failure(response, "Couldn't load the file");
  const source = (await response.json()) as SourceFile;
  const writable = source.writable === true;
  return {
    ...source,
    writable,
    readOnlyReason: writable
      ? undefined
      : source.truncated
        ? "This file is too long to edit here. Open it in your editor."
        : DEV_ONLY,
  };
};

const saveToLocal = async ({ file, text, base, force }: SaveSourceInput): Promise<SavedSource> => {
  const response = await fetch(ENDPOINTS.SAVE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ file, text, version: base.version, force: force === true }),
  });
  if (response.status === 409) {
    const disk = (await response.json()) as { text: string; version: string };
    throw new SaveConflictError({ ...base, text: disk.text, version: disk.version });
  }
  if (!response.ok) throw await failure(response, "Couldn't save the file");
  return { file, text, version: ((await response.json()) as { version?: string }).version };
};

const saveToFolder = async (
  project: string,
  { file, text, base, force }: SaveSourceInput,
): Promise<SavedSource> => {
  const input = projectStore.get(project)?.input;
  if (input?.type !== "handle") throw new Error(DROPPED_FOLDER);
  const disk = await readFolderFile(input.handle, file);
  if (!force && disk !== base.text) throw new SaveConflictError({ ...base, text: disk });
  await writeFolderFile(input.handle, file, text);
  return { file, text };
};

export const postSource = (project: string, input: SaveSourceInput): Promise<SavedSource> => {
  if (project === LOCAL_PROJECT) return saveToLocal(input);
  if (project === SAMPLE_PROJECT) return Promise.resolve({ file: input.file, text: input.text });
  return saveToFolder(project, input);
};

export const readLocalFolder = (
  input: FolderInput,
  onProgress: (files: number) => void,
): Promise<FolderRead> => readFolder(input, onProgress);

export const scanInWorker = (root: string, files: Array<[string, string]>): Promise<ApiCodeGraph> =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL("../../workers/scan.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (
      event: MessageEvent<{ ok: true; graph: ApiCodeGraph } | { ok: false; message: string }>,
    ) => {
      worker.terminate();
      if (event.data.ok) resolve(event.data.graph);
      else reject(new Error(event.data.message));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "The scan failed"));
    };
    worker.postMessage({ root, files });
  });
