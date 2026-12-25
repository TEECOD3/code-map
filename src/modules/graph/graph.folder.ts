import { isScannable, isSkippedDir } from "../../../scanner/host";
import type { FolderInput, FolderRead } from "./graph.types";

const MAX_FILES = 25_000;
const MAX_FILE_BYTES = 1_000_000;
const BATCH = 48;

interface PendingFile {
  path: string;
  read: () => Promise<File>;
}

const walkHandle = async (handle: FileSystemDirectoryHandle, prefix: string, out: PendingFile[]) => {
  for await (const [name, child] of handle.entries()) {
    if (out.length >= MAX_FILES) return;
    if (child.kind === "directory") {
      if (!isSkippedDir(name)) await walkHandle(child as FileSystemDirectoryHandle, `${prefix}${name}/`, out);
    } else if (isScannable(name)) {
      out.push({ path: prefix + name, read: () => (child as FileSystemFileHandle).getFile() });
    }
  }
};

const readEntries = (directory: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> =>
  new Promise((resolve, reject) => {
    const reader = directory.createReader();
    const all: FileSystemEntry[] = [];
    const next = () =>
      reader.readEntries((batch) => {
        if (!batch.length) resolve(all);
        else {
          all.push(...batch);
          next();
        }
      }, reject);
    next();
  });

const walkEntry = async (directory: FileSystemDirectoryEntry, prefix: string, out: PendingFile[]) => {
  for (const entry of await readEntries(directory)) {
    if (out.length >= MAX_FILES) return;
    if (entry.isDirectory) {
      if (!isSkippedDir(entry.name))
        await walkEntry(entry as FileSystemDirectoryEntry, `${prefix}${entry.name}/`, out);
    } else if (isScannable(entry.name)) {
      const file = entry as FileSystemFileEntry;
      out.push({
        path: prefix + entry.name,
        read: () => new Promise((resolve, reject) => file.file(resolve, reject)),
      });
    }
  }
};

const fromFileList = (files: ReadonlyArray<File>): { name: string; pending: PendingFile[] } => {
  const pending: PendingFile[] = [];
  let name = "project";
  for (const file of files) {
    const parts = (file.webkitRelativePath || file.name).split("/");
    name = parts[0] ?? name;
    const inside = parts.slice(1);
    if (inside.slice(0, -1).some(isSkippedDir) || !isScannable(inside[inside.length - 1] ?? "")) continue;
    pending.push({ path: inside.join("/"), read: async () => file });
    if (pending.length >= MAX_FILES) break;
  }
  return { name, pending };
};

export const readFolder = async (
  input: FolderInput,
  onProgress: (files: number) => void,
): Promise<FolderRead> => {
  let name: string;
  let pending: PendingFile[] = [];
  if (input.type === "handle") {
    name = input.handle.name;
    await walkHandle(input.handle, "", pending);
  } else if (input.type === "entry") {
    name = input.entry.name;
    await walkEntry(input.entry, "", pending);
  } else {
    ({ name, pending } = fromFileList(input.files));
  }

  const files: Array<[string, string]> = [];
  let skipped = 0;
  for (let start = 0; start < pending.length; start += BATCH) {
    const batch = await Promise.all(
      pending.slice(start, start + BATCH).map(async (item) => {
        const file = await item.read();
        if (file.size > MAX_FILE_BYTES) return null;
        return [item.path, await file.text()] as [string, string];
      }),
    );
    for (const entry of batch) {
      if (entry) files.push(entry);
      else skipped += 1;
    }
    onProgress(files.length);
  }
  return { name, files, skipped };
};

type PermissionedHandle = FileSystemHandle & {
  queryPermission?: (options: { mode: "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (options: { mode: "readwrite" }) => Promise<PermissionState>;
};

const fileHandleAt = async (root: FileSystemDirectoryHandle, path: string): Promise<FileSystemFileHandle> => {
  const parts = path.split("/").filter(Boolean);
  const name = parts.pop();
  if (!name) throw new Error("That isn't a file path.");
  let directory = root;
  for (const part of parts) directory = await directory.getDirectoryHandle(part);
  return directory.getFileHandle(name);
};

export const readFolderFile = async (root: FileSystemDirectoryHandle, path: string): Promise<string> =>
  (await (await fileHandleAt(root, path)).getFile()).text();

export const writeFolderFile = async (
  root: FileSystemDirectoryHandle,
  path: string,
  text: string,
): Promise<void> => {
  const handle = root as PermissionedHandle;
  const granted =
    (await handle.queryPermission?.({ mode: "readwrite" })) === "granted" ||
    (await handle.requestPermission?.({ mode: "readwrite" })) === "granted";
  if (!granted) throw new Error("The browser didn't allow writing to this folder.");
  const writable = await (await fileHandleAt(root, path)).createWritable();
  await writable.write(text);
  await writable.close();
};
