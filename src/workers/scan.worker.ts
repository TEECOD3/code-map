import { createMemoryHost } from "../../scanner/memory-host.ts";
import { scanRepository } from "../../scanner/scan.ts";

interface ScanRequest {
  root: string;
  files: Array<[string, string]>;
}

const reply = (message: unknown) =>
  (self as unknown as { postMessage(message: unknown): void }).postMessage(message);

self.onmessage = (event: MessageEvent<ScanRequest>) => {
  try {
    const { root, files } = event.data;
    reply({ ok: true, graph: scanRepository(createMemoryHost(root, files), root) });
  } catch (error) {
    reply({ ok: false, message: error instanceof Error ? error.message : "The scan failed" });
  }
};
