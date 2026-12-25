import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { isScannable, isSkippedDir } from "../scanner/host.ts";
import { createMemoryHost } from "../scanner/memory-host.ts";
import { scanRepository } from "../scanner/scan.ts";

const NAME = "avion";
const source = resolve(process.argv[2] ?? "../Avion");
const target = resolve(import.meta.dirname, "../public/samples");

const isWanted = (path: string): boolean => {
  const parts = path.split("/");
  const name = parts.pop() ?? "";
  return isScannable(name) && !parts.some(isSkippedDir);
};

const files = execFileSync("git", ["ls-files"], { cwd: source, encoding: "utf8" })
  .split("\n")
  .filter((path) => path && isWanted(path))
  .map((path): [string, string] => [path, readFileSync(resolve(source, path), "utf8")]);

const root = `/${NAME}`;
const graph = scanRepository(createMemoryHost(root, files), root);

mkdirSync(target, { recursive: true });
writeFileSync(resolve(target, `${NAME}.json`), JSON.stringify({ graph, files }));
copyFileSync(resolve(source, "LICENSE"), resolve(target, `${NAME}-LICENSE.txt`));

console.log(
  `${NAME}: ${graph.files.length} files, ${graph.symbols.length} symbols, ${graph.links.length} links`,
);
