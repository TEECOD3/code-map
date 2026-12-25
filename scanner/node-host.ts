import { readFileSync, readdirSync, statSync } from "node:fs";
import type { ScanHost } from "./host.ts";

const stat = (path: string) => {
  try {
    return statSync(path);
  } catch {
    return null;
  }
};

export const nodeHost: ScanHost = {
  readFile: (path) => {
    try {
      return readFileSync(path, "utf8");
    } catch {
      return undefined;
    }
  },
  readDir: (path) => {
    try {
      return readdirSync(path, { withFileTypes: true }).map((entry) => ({
        name: entry.name,
        dir: entry.isDirectory(),
      }));
    } catch {
      return [];
    }
  },
  isFile: (path) => stat(path)?.isFile() ?? false,
  isDir: (path) => stat(path)?.isDirectory() ?? false,
};
