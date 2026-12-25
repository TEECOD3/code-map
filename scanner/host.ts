export interface ScanHost {
  readFile(path: string): string | undefined;
  readDir(path: string): Array<{ name: string; dir: boolean }>;
  isFile(path: string): boolean;
  isDir(path: string): boolean;
}

export const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs"];
export const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  "dist",
  "build",
  "out",
  "coverage",
  ".turbo",
  "storybook-static",
  "public",
  ".git",
  ".vercel",
  ".cache",
  ".output",
  ".svelte-kit",
  "vendor",
]);
export const SKIP_FILE = /(\.d\.ts|\.stories\.[tj]sx?|\.test\.[tj]sx?|\.spec\.[tj]sx?|\.gen\.ts|\.min\.js)$/;
export const CONFIG_FILES = new Set([
  "package.json",
  "tsconfig.json",
  "jsconfig.json",
  "pnpm-workspace.yaml",
  "index.html",
]);

export const isSkippedDir = (name: string): boolean => SKIP_DIRS.has(name) || name.startsWith(".");

export const isScannable = (name: string): boolean =>
  CONFIG_FILES.has(name) ||
  /^tsconfig\..*json$/.test(name) ||
  (SOURCE_EXTENSIONS.some((ext) => name.endsWith(ext)) && !SKIP_FILE.test(name));

export const paths = {
  normalize(path: string): string {
    const absolute = path.startsWith("/");
    const out: string[] = [];
    for (const part of path.split("/")) {
      if (!part || part === ".") continue;
      if (part === "..") out.pop();
      else out.push(part);
    }
    return (absolute ? "/" : "") + out.join("/");
  },
  join(...parts: string[]): string {
    return paths.normalize(parts.filter(Boolean).join("/"));
  },
  resolve(base: string, path: string): string {
    return path.startsWith("/") ? paths.normalize(path) : paths.normalize(`${base}/${path}`);
  },
  dirname(path: string): string {
    const index = path.lastIndexOf("/");
    return index <= 0 ? "/" : path.slice(0, index);
  },
  relative(from: string, to: string): string {
    const a = paths.normalize(from).split("/").filter(Boolean);
    const b = paths.normalize(to).split("/").filter(Boolean);
    let shared = 0;
    while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared += 1;
    return [...Array(a.length - shared).fill(".."), ...b.slice(shared)].join("/");
  },
};
