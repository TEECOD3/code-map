import * as React from "react";
import {
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandDialog,
  CommandItem,
  CommandList,
} from "teecode-ui";
import { KIND_COLOR, KIND_LABEL } from "../graph.constants";
import type { CodeGraph, SearchHit } from "../graph.types";
import { useSearch } from "../usecases/useSearch";

export function SearchMenu({
  graph,
  open,
  onOpenChange,
  onPick,
}: {
  graph: CodeGraph | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (hit: SearchHit) => void;
}) {
  const [text, setText] = React.useState("");
  const hits = useSearch(graph, text);
  React.useEffect(() => {
    if (!open) setText("");
  }, [open]);

  const groups: Array<{ heading: string; items: SearchHit[] }> = [
    { heading: "Workspaces", items: hits.filter((hit) => hit.type === "workspace").slice(0, 5) },
    { heading: "Symbols", items: hits.filter((hit) => hit.type === "symbol") },
    { heading: "Files", items: hits.filter((hit) => hit.type === "file").slice(0, 10) },
  ];

  const pick = (hit: SearchHit) => {
    onOpenChange(false);
    onPick(hit);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search code"
      label="Search code"
      shouldFilter={false}
      value={text}
      onValueChange={setText}
    >
      <CommandInput placeholder="A component, hook, function, file or workspace…" />
      <CommandList className="max-h-[60vh]">
        {text.trim() ? (
          <CommandEmpty>Nothing matches “{text.trim()}”.</CommandEmpty>
        ) : (
          <div className="px-4 py-6 text-[13px] text-[var(--map-muted)]">
            Type a name. Enter focuses the map on it.
          </div>
        )}
        {groups.map((group) =>
          group.items.length ? (
            <CommandGroup key={group.heading} heading={group.heading}>
              {group.items.map((hit) => {
                if (hit.type === "workspace") {
                  return (
                    <CommandItem
                      key={`w:${hit.workspace.name}`}
                      value={`w:${hit.workspace.name}`}
                      onSelect={() => pick(hit)}
                    >
                      <span className="font-mono text-[13px]">{hit.workspace.short}</span>
                      <span className="ml-auto truncate font-mono text-[11px] text-[var(--map-subtle)]">
                        {hit.workspace.dir}
                      </span>
                    </CommandItem>
                  );
                }
                if (hit.type === "file") {
                  return (
                    <CommandItem
                      key={`f:${hit.file.id}`}
                      value={`f:${hit.file.id}`}
                      onSelect={() => pick(hit)}
                    >
                      <span className="font-mono text-[13px]">{hit.file.name}</span>
                      <span className="ml-auto max-w-[60%] truncate font-mono text-[11px] text-[var(--map-subtle)]">
                        {hit.file.id}
                      </span>
                    </CommandItem>
                  );
                }
                return (
                  <CommandItem
                    key={`s:${hit.symbol.id}`}
                    value={`s:${hit.symbol.id}`}
                    onSelect={() => pick(hit)}
                  >
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: KIND_COLOR[hit.symbol.kind] }}
                      aria-hidden
                    />
                    <span className="font-mono text-[13px]">{hit.symbol.name}</span>
                    <span className="font-mono text-[11px]" style={{ color: KIND_COLOR[hit.symbol.kind] }}>
                      {KIND_LABEL[hit.symbol.kind]}
                    </span>
                    <span className="ml-auto max-w-[50%] truncate font-mono text-[11px] text-[var(--map-subtle)]">
                      {hit.symbol.file.replace(/^(apps|packages)\//, "")}
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ) : null,
        )}
      </CommandList>
    </CommandDialog>
  );
}
