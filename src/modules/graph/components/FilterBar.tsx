import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "teecode-ui";
import { cn } from "@/utils/cn";
import { DEPTH_OPTIONS, KIND_COLOR, KIND_PLURAL, NODE_KINDS } from "../graph.constants";
import type { NodeKind } from "../graph.types";

const chip =
  "flex h-8 shrink-0 items-center gap-2 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors";

export interface FilterBarProps {
  kinds: ReadonlySet<NodeKind>;
  onToggleKind: (kind: NodeKind) => void;
  showKinds: boolean;
  folder?: {
    value: string;
    options: ReadonlyArray<{ folder: string; files: number }>;
    onChange: (folder: string) => void;
  };
  hideUnlinked?: { value: boolean; onChange: (value: boolean) => void };
  depth?: { value: number; onChange: (depth: number) => void };
}

export function FilterBar({ kinds, onToggleKind, showKinds, folder, hideUnlinked, depth }: FilterBarProps) {
  return (
    <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      {showKinds
        ? NODE_KINDS.map((kind) => {
            const on = kinds.has(kind);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                onClick={() => onToggleKind(kind)}
                className={cn(
                  chip,
                  on
                    ? "border-[var(--map-line)] bg-[var(--map-card-head)] text-[var(--map-ink)]"
                    : "border-transparent text-[var(--map-subtle)] hover:text-[var(--map-muted)]",
                )}
              >
                <span
                  className="size-2 rounded-full"
                  style={{ background: on ? KIND_COLOR[kind] : "var(--map-line)" }}
                  aria-hidden
                />
                {KIND_PLURAL[kind]}
              </button>
            );
          })
        : null}

      {folder ? (
        <>
          <span className="mx-1 h-5 w-px bg-[var(--map-line)]" aria-hidden />
          <Select value={folder.value} onValueChange={folder.onChange}>
            <SelectTrigger
              size="sm"
              aria-label="Folder"
              className="h-8 w-auto min-w-40 shrink-0 rounded-lg border-[var(--map-line)] bg-[var(--map-card)] px-2.5 font-mono text-[12px] normal-case tracking-normal"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              <SelectItem value="all">All folders</SelectItem>
              {folder.options.map((option) => (
                <SelectItem key={option.folder} value={option.folder}>
                  {option.folder} · {option.files}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      ) : null}

      {hideUnlinked ? (
        <button
          type="button"
          aria-pressed={hideUnlinked.value}
          onClick={() => hideUnlinked.onChange(!hideUnlinked.value)}
          className={cn(
            chip,
            hideUnlinked.value
              ? "border-[var(--map-line)] bg-[var(--map-card-head)] text-[var(--map-ink)]"
              : "border-transparent text-[var(--map-subtle)] hover:text-[var(--map-muted)]",
          )}
        >
          Linked only
        </button>
      ) : null}

      {depth ? (
        <>
          <span className="mx-1 h-5 w-px bg-[var(--map-line)]" aria-hidden />
          <span className="pl-1 text-[12px] text-[var(--map-muted)]">Steps out</span>
          <div
            role="group"
            aria-label="Steps out"
            className="flex rounded-lg border border-[var(--map-line)] p-0.5"
          >
            {DEPTH_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={depth.value === option}
                onClick={() => depth.onChange(option)}
                className={cn(
                  "h-6 min-w-7 rounded-md px-2 font-mono text-[12px] transition-colors",
                  depth.value === option
                    ? "bg-[var(--map-ink)] text-[var(--map-card)]"
                    : "text-[var(--map-muted)] hover:text-[var(--map-ink)]",
                )}
              >
                {option}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
