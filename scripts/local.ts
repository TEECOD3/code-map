import { statSync } from "node:fs";
import { resolve } from "node:path";
import { createServer } from "vite";

const folder = process.argv[2];
const root = folder ? resolve(process.env.INIT_CWD ?? process.cwd(), folder) : null;

if (!root || !statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(folder ? `There is no folder at ${root}.` : "Usage: pnpm local <path to a project>");
  process.exit(1);
}

process.env.CODE_MAP_ROOT = root;

const server = await createServer({
  root: resolve(import.meta.dirname, ".."),
  server: { open: !process.env.CI },
});
await server.listen();
console.log(`Code Map is reading ${root}`);
server.printUrls();
