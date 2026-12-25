import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { nodeHost } from "./node-host.ts";
import { scanRepository } from "./scan.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(process.argv[2] ?? resolve(here, "../../../.."));
const out = resolve(process.argv[3] ?? resolve(here, "../.cache/graph.json"));

const graph = scanRepository(nodeHost, root.split("\\").join("/"));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(graph));

const kinds = graph.symbols.reduce<Record<string, number>>(
  (counts, symbol) => ({ ...counts, [symbol.kind]: (counts[symbol.kind] ?? 0) + 1 }),
  {},
);
console.log(`Scanned ${root} in ${graph.durationMs}ms`);
console.log(
  `${graph.workspaces.length} workspaces, ${graph.files.length} files, ${graph.symbols.length} symbols, ${graph.links.length} links`,
);
console.log(
  Object.entries(kinds)
    .map(([kind, count]) => `${kind} ${count}`)
    .join(" · "),
);
console.log(`Wrote ${out}`);
