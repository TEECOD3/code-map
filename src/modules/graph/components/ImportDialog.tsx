import * as React from "react";
import { FolderIcon, LoaderIcon } from "teecode-ui/icons";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "teecode-ui";
import { cn } from "@/utils/cn";
import type { FolderInput, ImportProgress, Project } from "../graph.types";
import { useImportFolder } from "../usecases/useImportFolder";

type DirectoryPicker = (options?: { mode?: "read" }) => Promise<FileSystemDirectoryHandle>;
type HandleItem = DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> };

const picker = (): DirectoryPicker | undefined =>
  (window as unknown as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker;

const progressLabel = (progress: ImportProgress): string =>
  progress.phase === "reading"
    ? `Reading files… ${progress.files.toLocaleString()}`
    : `Mapping how ${progress.files.toLocaleString()} files link together…`;

export function ImportDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: (project: Project) => void;
}) {
  const importer = useImportFolder();
  const fileInput = React.useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      setNotice(null);
      importer.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const start = (input: FolderInput) => {
    setNotice(null);
    importer.mutate(input, {
      onSuccess: (project) => {
        onOpenChange(false);
        onImported(project);
      },
    });
  };

  const choose = async () => {
    const pick = picker();
    if (!pick) {
      fileInput.current?.click();
      return;
    }
    try {
      start({ type: "handle", handle: await pick({ mode: "read" }) });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setNotice("The browser didn't let us open that folder.");
    }
  };

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (importer.isPending) return;
    const item = [...event.dataTransfer.items].find((candidate) => candidate.kind === "file") as
      HandleItem | undefined;
    if (!item) return;
    if (item.getAsFileSystemHandle) {
      void item
        .getAsFileSystemHandle()
        .then((handle) =>
          handle?.kind === "directory"
            ? start({ type: "handle", handle: handle as FileSystemDirectoryHandle })
            : setNotice("Drop a folder, not a single file."),
        );
      return;
    }
    const entry = item.webkitGetAsEntry();
    if (entry?.isDirectory) start({ type: "entry", entry: entry as FileSystemDirectoryEntry });
    else setNotice("Drop a folder, not a single file.");
  };

  const busy = importer.isPending;
  const error = notice ?? (importer.error instanceof Error ? importer.error.message : null);

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent
        size="lg"
        className="rounded-2xl border-[var(--map-line)] bg-[var(--map-card)] p-0 text-[var(--map-ink)]"
      >
        <div className="flex flex-col gap-1.5 px-6 pt-6">
          <DialogTitle className="font-sans text-[18px] font-semibold tracking-tight normal-case">
            Open a project
          </DialogTitle>
          <DialogDescription className="text-[13.5px] leading-relaxed text-[var(--map-muted)]">
            Choose a folder on this computer. Code Map reads its TypeScript and JavaScript files and maps them
            here in your browser. Nothing is uploaded.
          </DialogDescription>
        </div>

        <div className="p-6">
          <div
            onDragOver={(event) => {
              event.preventDefault();
              if (!busy) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              "flex h-52 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 text-center transition-colors",
              dragging ? "border-[var(--map-ink)] bg-[var(--map-card-head)]" : "border-[var(--map-line)]",
            )}
          >
            {busy ? (
              <>
                <LoaderIcon className="size-6 animate-spin text-[var(--map-muted)]" />
                <p className="text-[14px] font-medium" aria-live="polite">
                  {importer.progress ? progressLabel(importer.progress) : "Starting…"}
                </p>
                <p className="text-[12.5px] text-[var(--map-muted)]">Big projects take a few seconds.</p>
              </>
            ) : (
              <>
                <span className="grid size-11 place-items-center rounded-xl bg-[var(--map-card-head)] text-[var(--map-muted)]">
                  <FolderIcon className="size-5" />
                </span>
                <p className="text-[14px] font-medium">
                  {dragging ? "Drop to open it" : "Drop a project folder here"}
                </p>
                <button
                  type="button"
                  onClick={() => void choose()}
                  className="h-9 rounded-lg bg-[var(--map-ink)] px-4 text-[13px] font-medium text-[var(--map-card)] transition-opacity hover:opacity-85"
                >
                  Choose folder
                </button>
              </>
            )}
          </div>

          {error ? (
            <p role="alert" className="mt-3 text-[13px] text-[var(--map-critical)]">
              {error}
            </p>
          ) : null}

          <ul className="mt-4 flex flex-col gap-1 text-[12.5px] text-[var(--map-muted)]">
            <li>Works with monorepos (pnpm, npm, yarn or bun workspaces) and single apps.</li>
            <li>Dependencies, build output and hidden folders are skipped. Up to 25,000 files.</li>
            <li>The project stays open until you close this tab.</li>
          </ul>
        </div>

        <input
          ref={(element) => {
            fileInput.current = element;
            element?.setAttribute("webkitdirectory", "");
          }}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            if (files.length) start({ type: "files", files });
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
