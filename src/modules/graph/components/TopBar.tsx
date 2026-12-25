import * as React from "react";
import { ChevronRightIcon, FolderIcon, RefreshIcon, SearchIcon } from "teecode-ui/icons";
import { ThemeToggle } from "teecode-ui";
import { MapMark } from "@/components/MapMark";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/utils/cn";

export interface Crumb {
  label: string;
  href?: string;
}

const ago = (iso: string, now: number): string => {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} h ago`;
};

export function TopBar({
  crumbs,
  onNavigate,
  onSearch,
  onRescan,
  rescanning,
  rescanLabel,
  generatedAt,
  stats,
  projectMenu,
  isSample,
  onOpenFolder,
}: {
  crumbs: ReadonlyArray<Crumb>;
  onNavigate: (href: string) => void;
  onSearch: () => void;
  onRescan: () => void;
  rescanning: boolean;
  rescanLabel?: string;
  generatedAt?: string;
  stats?: string;
  projectMenu?: React.ReactNode;
  isSample: boolean;
  onOpenFolder: () => void;
}) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <header className="pointer-events-auto flex h-14 items-center gap-4 rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] px-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <button
        type="button"
        onClick={() => onNavigate(ROUTES.HOME)}
        className="flex shrink-0 items-center gap-2.5 rounded-lg pr-2"
        aria-label="Code Map home"
      >
        <MapMark />
        <span className="hidden text-[14px] font-semibold lg:inline">Code Map</span>
      </button>
      {projectMenu}

      <nav
        aria-label="Where you are"
        className="flex min-w-0 flex-1 items-center justify-center gap-1 text-[13.5px] max-sm:invisible"
      >
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <React.Fragment key={`${crumb.label}-${index}`}>
              {index > 0 ? (
                <ChevronRightIcon className="size-3.5 shrink-0 text-[var(--map-subtle)]" aria-hidden />
              ) : null}
              {crumb.href && !last ? (
                <button
                  type="button"
                  onClick={() => onNavigate(crumb.href!)}
                  className="truncate rounded-md px-1.5 py-1 text-[var(--map-muted)] transition-colors hover:bg-[var(--map-card-head)] hover:text-[var(--map-ink)]"
                >
                  {crumb.label}
                </button>
              ) : (
                <span
                  className={cn(
                    "truncate px-1.5 py-1",
                    last ? "font-semibold text-[var(--map-ink)]" : "text-[var(--map-muted)]",
                  )}
                  aria-current={last ? "page" : undefined}
                >
                  {crumb.label}
                </span>
              )}
            </React.Fragment>
          );
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onSearch}
          className="hidden h-9 w-56 items-center gap-2 rounded-lg border border-[var(--map-line)] bg-[var(--map-card-head)] px-3 text-[13px] text-[var(--map-subtle)] transition-colors hover:border-[var(--map-edge)] md:flex"
        >
          <SearchIcon className="size-4" aria-hidden />
          <span className="flex-1 text-left">Search code…</span>
          <kbd className="rounded border border-[var(--map-line)] bg-[var(--map-card)] px-1.5 font-mono text-[10.5px]">
            ⌘K
          </kbd>
        </button>
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search code"
          className="grid size-9 place-items-center rounded-lg border border-[var(--map-line)] md:hidden"
        >
          <SearchIcon className="size-4" />
        </button>
        {isSample ? (
          <button
            type="button"
            onClick={onOpenFolder}
            className="flex h-9 items-center gap-2 rounded-lg bg-[var(--map-ink)] px-3.5 text-[13px] font-medium text-[var(--map-card)] transition-opacity hover:opacity-85"
          >
            <FolderIcon className="size-4" aria-hidden />
            <span className="hidden sm:inline">Open your project</span>
            <span className="sr-only sm:hidden">Open your project</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onRescan}
            disabled={rescanning}
            title={generatedAt ? `Scanned ${ago(generatedAt, now)}${stats ? ` · ${stats}` : ""}` : undefined}
            className="flex h-9 items-center gap-2 rounded-lg bg-[var(--map-ink)] px-3.5 text-[13px] font-medium text-[var(--map-card)] transition-opacity hover:opacity-85 disabled:opacity-60"
          >
            <RefreshIcon className={cn("size-4", rescanning && "animate-spin")} aria-hidden />
            <span className="hidden sm:inline">{rescanning ? (rescanLabel ?? "Scanning…") : "Rescan"}</span>
          </button>
        )}
        <span className="mx-1 hidden h-6 w-px bg-[var(--map-line)] sm:block" aria-hidden />
        <ThemeToggle size="sm" />
      </div>
    </header>
  );
}
