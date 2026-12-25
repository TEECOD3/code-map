import type { SourceFile } from "./graph.types";

export class SaveConflictError extends Error {
  readonly disk: SourceFile;

  constructor(disk: SourceFile) {
    super("This file changed on disk since you opened it.");
    this.disk = disk;
  }
}
