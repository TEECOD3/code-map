import { CheckIcon, ChevronsUpDownIcon, FolderIcon, GlobeIcon, HardDriveIcon } from "teecode-ui/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "teecode-ui";
import { HAS_LOCAL_PROJECT, LOCAL_PROJECT, SAMPLE, SAMPLE_PROJECT } from "../graph.constants";
import type { Project } from "../graph.types";

export function ProjectMenu({
  current,
  currentName,
  localName,
  projects,
  onSwitch,
  onOpenFolder,
}: {
  current: string;
  currentName: string;
  localName: string;
  projects: ReadonlyArray<Project>;
  onSwitch: (id: string) => void;
  onOpenFolder: () => void;
}) {
  const item = "flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px]";
  const label = "px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-[var(--map-subtle)]";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-9 max-w-56 items-center gap-2 rounded-lg border border-[var(--map-line)] px-2.5 text-[13px] font-medium transition-colors hover:bg-[var(--map-card-head)]"
        >
          {current === LOCAL_PROJECT ? (
            <HardDriveIcon className="size-4 shrink-0 text-[var(--map-muted)]" />
          ) : (
            <FolderIcon className="size-4 shrink-0 text-[var(--map-muted)]" />
          )}
          <span className="truncate">{currentName}</span>
          <ChevronsUpDownIcon className="size-3.5 shrink-0 text-[var(--map-subtle)]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-72 rounded-xl border-[var(--map-line)] bg-[var(--map-card)] p-1.5"
      >
        {HAS_LOCAL_PROJECT ? (
          <>
            <DropdownMenuLabel className={label}>On this computer</DropdownMenuLabel>
            <DropdownMenuItem className={item} onSelect={() => onSwitch(LOCAL_PROJECT)}>
              <HardDriveIcon className="size-4 text-[var(--map-muted)]" />
              <span className="flex-1 truncate">{localName}</span>
              {current === LOCAL_PROJECT ? <CheckIcon className="size-4" /> : null}
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuLabel className={label}>Sample</DropdownMenuLabel>
        <DropdownMenuItem className={item} onSelect={() => onSwitch(SAMPLE_PROJECT)}>
          <GlobeIcon className="size-4 text-[var(--map-muted)]" />
          <span className="flex-1 truncate">{SAMPLE.TITLE}, an online shop</span>
          {current === SAMPLE_PROJECT ? <CheckIcon className="size-4" /> : null}
        </DropdownMenuItem>
        {projects.length ? (
          <>
            <DropdownMenuLabel className={label}>Opened in this tab</DropdownMenuLabel>
            {projects.map((project) => (
              <DropdownMenuItem key={project.id} className={item} onSelect={() => onSwitch(project.id)}>
                <FolderIcon className="size-4 text-[var(--map-muted)]" />
                <span className="flex-1 truncate">{project.name}</span>
                <span className="font-mono text-[11px] text-[var(--map-subtle)]">{project.files} files</span>
                {current === project.id ? <CheckIcon className="size-4" /> : null}
              </DropdownMenuItem>
            ))}
          </>
        ) : null}
        <DropdownMenuSeparator className="my-1.5 bg-[var(--map-line)]" />
        <DropdownMenuItem className={item} onSelect={onOpenFolder}>
          <FolderIcon className="size-4 text-[var(--map-muted)]" />
          <span className="flex-1">Open a folder…</span>
          <span className="font-mono text-[11px] text-[var(--map-subtle)]">⌘O</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
