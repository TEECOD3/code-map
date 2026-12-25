import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import type { Connect, Plugin } from "vite";
import { nodeHost } from "../scanner/node-host.ts";
import { scanRepository } from "../scanner/scan.ts";

const MAX_SOURCE_BYTES = 600_000;
const MAX_BODY_BYTES = 2_000_000;

const versionOf = (content: Buffer | string): string => createHash("sha1").update(content).digest("hex");

const isOwnPage = ({ headers }: Connect.IncomingMessage): boolean =>
  headers["content-type"]?.startsWith("application/json") === true &&
  headers.origin === `http://${headers.host}`;

const readBody = (request: Connect.IncomingMessage): Promise<string> =>
  new Promise((resolveBody, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("That file is too large to save from here."));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolveBody(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });

export function localProject(root: string): Plugin {
  let cached: string | null = null;
  let scanned = new Set<string>();

  const scan = () => {
    const graph = scanRepository(nodeHost, root);
    scanned = new Set(graph.files.map((file) => file.id));
    cached = JSON.stringify(graph);
  };

  const send = (response: Parameters<Connect.NextHandleFunction>[1], status: number, body: unknown) => {
    response.statusCode = status;
    response.setHeader("content-type", "application/json");
    response.setHeader("cache-control", "no-store");
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  };

  const graphHandler: Connect.NextHandleFunction = (request, response) => {
    try {
      if (!cached || request.url?.includes("fresh=1")) scan();
      send(response, 200, cached);
    } catch (error) {
      send(response, 500, { message: error instanceof Error ? error.message : "The scan failed" });
    }
  };

  const scannedPath = (file: string): string | null => {
    if (!cached) scan();
    const absolute = resolve(root, file);
    return scanned.has(file) && absolute.startsWith(root + sep) ? absolute : null;
  };

  const readSource = (
    file: string,
    writable: boolean,
    response: Parameters<Connect.NextHandleFunction>[1],
  ) => {
    const absolute = scannedPath(file);
    if (!absolute) {
      send(response, 404, { message: "That file isn't in the scan." });
      return;
    }
    const buffer = readFileSync(absolute);
    const truncated = buffer.length > MAX_SOURCE_BYTES;
    send(response, 200, {
      file,
      text: buffer.subarray(0, MAX_SOURCE_BYTES).toString("utf8"),
      truncated,
      version: versionOf(buffer),
      writable: writable && !truncated,
    });
  };

  const saveSource = async (
    request: Connect.IncomingMessage,
    response: Parameters<Connect.NextHandleFunction>[1],
  ) => {
    const body = JSON.parse(await readBody(request)) as {
      file?: unknown;
      text?: unknown;
      version?: unknown;
      force?: unknown;
    };
    if (typeof body.file !== "string" || typeof body.text !== "string") {
      send(response, 400, { message: "A save needs a file and its text." });
      return;
    }
    const absolute = scannedPath(body.file);
    if (!absolute) {
      send(response, 404, { message: "That file isn't in the scan, so it can't be saved from here." });
      return;
    }
    const current = readFileSync(absolute);
    if (body.force !== true && body.version !== versionOf(current)) {
      send(response, 409, {
        message: "This file changed on disk since you opened it.",
        text: current.toString("utf8"),
        version: versionOf(current),
      });
      return;
    }
    writeFileSync(absolute, body.text, "utf8");
    send(response, 200, { file: body.file, version: versionOf(body.text) });
  };

  const sourceHandler =
    (writable: boolean): Connect.NextHandleFunction =>
    (request, response) => {
      const fail = (error: unknown, fallback: string) =>
        send(response, 500, { message: error instanceof Error ? error.message : fallback });
      if (request.method === "POST") {
        if (!writable) {
          send(response, 405, { message: "Saving only works while Code Map runs with “pnpm local”." });
          return;
        }
        if (!isOwnPage(request)) {
          send(response, 403, { message: "Saves are only accepted from Code Map itself." });
          return;
        }
        saveSource(request, response).catch((error: unknown) => fail(error, "Couldn't save the file"));
        return;
      }
      try {
        readSource(
          new URL(request.url ?? "", "http://localhost").searchParams.get("file") ?? "",
          writable,
          response,
        );
      } catch (error) {
        fail(error, "Couldn't read the file");
      }
    };

  const mount = (middlewares: Connect.Server, writable: boolean) => {
    middlewares.use("/api/graph", graphHandler);
    middlewares.use("/api/source", sourceHandler(writable));
  };

  return {
    name: "local-project",
    configureServer: (server) => mount(server.middlewares, true),
    configurePreviewServer: (server) => mount(server.middlewares, false),
  };
}
