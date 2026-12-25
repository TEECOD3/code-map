import { paths, type ScanHost } from "./host.ts";

export const createMemoryHost = (root: string, files: ReadonlyArray<readonly [string, string]>): ScanHost => {
  const contents = new Map<string, string>();
  const children = new Map<string, Map<string, boolean>>([[paths.normalize(root), new Map()]]);
  for (const [relative, text] of files) {
    const path = paths.join(root, relative);
    contents.set(path, text);
    let child = path;
    let isDir = false;
    while (child !== paths.normalize(root) && child !== "/") {
      const parent = paths.dirname(child);
      if (!children.has(parent)) children.set(parent, new Map());
      children.get(parent)!.set(child.slice(parent === "/" ? 1 : parent.length + 1), isDir);
      child = parent;
      isDir = true;
    }
  }
  return {
    readFile: (path) => contents.get(paths.normalize(path)),
    readDir: (path) =>
      [...(children.get(paths.normalize(path))?.entries() ?? [])].map(([name, dir]) => ({ name, dir })),
    isFile: (path) => contents.has(paths.normalize(path)),
    isDir: (path) => children.has(paths.normalize(path)),
  };
};
