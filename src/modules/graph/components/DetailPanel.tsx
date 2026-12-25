import * as React from "react";
import { CloseIcon, ExternalLinkIcon, TargetIcon } from "teecode-ui/icons";
import { NetworkIcon } from "@/components/icons";
import { cn } from "@/utils/cn";
import { editorHref, ROUTES } from "@/lib/routes";
import { KIND_COLOR, KIND_LABEL } from "../graph.constants";
import type { CodeGraph, CodeSymbol, Neighbour, PanelTab } from "../graph.types";
import type { Details } from "../usecases/useDetails";
import { CodeView } from "./CodeView";

const LIST_LIMIT = 40;

interface PanelActions {
  graph: CodeGraph;
  project: string;
  canOpenEditor: boolean;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  root: string;
  depth: number;
  onClose: () => void;
  onNavigate: (href: string) => void;
  onPickSymbol: (id: string) => void;
  onPickFile: (id: string) => void;
}

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="border-t border-[var(--map-line)] px-5 py-4">
      <h3 className="mb-2.5 flex items-baseline gap-2 text-[12px] font-semibold tracking-wide text-[var(--map-muted)] uppercase">
        {title}
        {count !== undefined ? (
          <span className="font-mono text-[11px] font-normal normal-case">{count}</span>
        ) : null}
      </h3>
      {children}
    </section>
  );
}

function SymbolLine({ symbol, detail, onPick }: { symbol: CodeSymbol; detail?: string; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      className="group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-[var(--map-card-head)]"
    >
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ background: KIND_COLOR[symbol.kind] }}
        aria-hidden
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-mono text-[12.5px] text-[var(--map-ink)]">{symbol.name}</span>
        {detail ? (
          <span className="block truncate font-mono text-[10.5px] text-[var(--map-subtle)]">{detail}</span>
        ) : null}
      </span>
    </button>
  );
}

function NeighbourList({
  items,
  root,
  onPick,
}: {
  items: ReadonlyArray<Neighbour>;
  root: (symbol: CodeSymbol) => string;
  onPick: (id: string) => void;
}) {
  const [all, setAll] = React.useState(false);
  if (!items.length) return <p className="px-2 text-[12.5px] text-[var(--map-subtle)]">Nothing.</p>;
  const shown = all ? items : items.slice(0, LIST_LIMIT);
  return (
    <div className="flex flex-col">
      {shown.map(({ symbol, link }) => (
        <SymbolLine
          key={symbol.id}
          symbol={symbol}
          detail={`${link.kind}${link.members.length ? ` .${link.members.slice(0, 3).join(", .")}` : ""} · ${root(symbol)}`}
          onPick={() => onPick(symbol.id)}
        />
      ))}
      {items.length > shown.length ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mt-1 self-start px-2 text-[12px] font-medium text-[var(--map-muted)] underline underline-offset-4 hover:text-[var(--map-ink)]"
        >
          Show all {items.length}
        </button>
      ) : null}
    </div>
  );
}

const action =
  "flex h-8 items-center gap-1.5 rounded-lg border border-[var(--map-line)] px-2.5 text-[12.5px] font-medium transition-colors hover:bg-[var(--map-card-head)]";

export function DetailPanel({ details, ...actions }: { details: Details } & PanelActions) {
  const where = (symbol: CodeSymbol) => symbol.file.split("/").slice(-2).join("/");

  let header: React.ReactNode;
  let body: React.ReactNode;
  let code: React.ReactNode = null;

  if (details.type === "symbol") {
    const { symbol, file, workspace, uses, usedBy } = details.value;
    header = (
      <>
        <p className="font-mono text-[11px]" style={{ color: KIND_COLOR[symbol.kind] }}>
          {KIND_LABEL[symbol.kind]}
          {symbol.exported ? " · exported" : " · local"}
        </p>
        <h2 className="mt-1 font-mono text-[17px] font-semibold break-all">{symbol.name}</h2>
        <p className="mt-1 font-mono text-[11px] break-all text-[var(--map-muted)]">
          {workspace.short} · {file.path}
          {symbol.line > 0 ? `:${symbol.line}` : ""}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => actions.onNavigate(ROUTES.FOCUS(symbol.id, actions.depth))}
            className={action}
          >
            <TargetIcon className="size-3.5" /> Focus
          </button>
          <button
            type="button"
            onClick={() => actions.onNavigate(ROUTES.WORKSPACE(workspace.name))}
            className={action}
          >
            <NetworkIcon className="size-3.5" /> {workspace.short}
          </button>
          {actions.canOpenEditor ? (
            <a href={editorHref(actions.root, symbol.file, symbol.line)} className={action}>
              <ExternalLinkIcon className="size-3.5" /> Open in editor
            </a>
          ) : null}
        </div>
      </>
    );
    code = (
      <CodeView
        graph={actions.graph}
        project={actions.project}
        fileId={file.id}
        range={symbol.line > 0 ? { start: symbol.line, end: symbol.endLine || symbol.line } : undefined}
        currentId={symbol.id}
        onPick={actions.onPickSymbol}
      />
    );
    body = (
      <>
        <Section title="Uses" count={uses.length}>
          <NeighbourList items={uses} root={where} onPick={actions.onPickSymbol} />
        </Section>
        <Section title="Used by" count={usedBy.length}>
          <NeighbourList items={usedBy} root={where} onPick={actions.onPickSymbol} />
        </Section>
      </>
    );
  } else if (details.type === "file") {
    const { file, workspace, symbols, imports, importedBy } = details.value;
    header = (
      <>
        <p className="font-mono text-[11px] text-[var(--map-muted)]">
          file · {file.role} · {file.lines} lines
        </p>
        <h2 className="mt-1 font-mono text-[17px] font-semibold break-all">{file.name}</h2>
        <p className="mt-1 font-mono text-[11px] break-all text-[var(--map-muted)]">
          {workspace.short} · {file.path}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {actions.canOpenEditor ? (
            <a href={editorHref(actions.root, file.id, 1)} className={action}>
              <ExternalLinkIcon className="size-3.5" /> Open in editor
            </a>
          ) : (
            <button type="button" onClick={() => actions.onTab("code")} className={action}>
              View code
            </button>
          )}
        </div>
      </>
    );
    const fileLine = (other: { id: string; name: string; path: string; workspace: string }) => (
      <button
        key={other.id}
        type="button"
        onClick={() => actions.onPickFile(other.id)}
        className="flex w-full flex-col rounded-md px-2 py-1.5 text-left transition-colors hover:bg-[var(--map-card-head)]"
      >
        <span className="truncate font-mono text-[12.5px]">{other.name}</span>
        <span className="truncate font-mono text-[10.5px] text-[var(--map-subtle)]">
          {other.workspace === workspace.name ? other.path : `${other.workspace} · ${other.path}`}
        </span>
      </button>
    );
    code = (
      <CodeView
        graph={actions.graph}
        project={actions.project}
        fileId={file.id}
        onPick={actions.onPickSymbol}
      />
    );
    body = (
      <>
        <Section title="Declares" count={symbols.length}>
          {symbols.length ? (
            symbols.map((symbol) => (
              <SymbolLine
                key={symbol.id}
                symbol={symbol}
                detail={`${KIND_LABEL[symbol.kind]}${symbol.line ? ` · line ${symbol.line}` : ""}`}
                onPick={() => actions.onPickSymbol(symbol.id)}
              />
            ))
          ) : (
            <p className="px-2 text-[12.5px] text-[var(--map-subtle)]">Nothing.</p>
          )}
        </Section>
        <Section title="Imports" count={imports.length}>
          {imports.length ? (
            imports.slice(0, LIST_LIMIT).map(fileLine)
          ) : (
            <p className="px-2 text-[12.5px] text-[var(--map-subtle)]">Nothing from this repo.</p>
          )}
        </Section>
        <Section title="Imported by" count={importedBy.length}>
          {importedBy.length ? (
            importedBy.slice(0, LIST_LIMIT).map(fileLine)
          ) : (
            <p className="px-2 text-[12.5px] text-[var(--map-subtle)]">Nothing imports it.</p>
          )}
        </Section>
      </>
    );
  } else {
    const { workspace, uses, usedBy, external, topSymbols } = details.value;
    const workspaceLine = ({
      workspace: other,
      count,
    }: {
      workspace: { name: string; short: string; dir: string };
      count: number;
    }) => (
      <button
        key={other.name}
        type="button"
        onClick={() => actions.onNavigate(ROUTES.WORKSPACE(other.name))}
        className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-[var(--map-card-head)]"
      >
        <span className="min-w-0">
          <span className="block truncate font-mono text-[12.5px]">{other.short}</span>
          <span className="block truncate font-mono text-[10.5px] text-[var(--map-subtle)]">{other.dir}</span>
        </span>
        <span className="shrink-0 font-mono text-[11.5px] text-[var(--map-muted)]">{count} links</span>
      </button>
    );
    header = (
      <>
        <p className="font-mono text-[11px] text-[var(--map-muted)]">
          {workspace.kind} · {workspace.group}
        </p>
        <h2 className="mt-1 font-mono text-[17px] font-semibold break-all">{workspace.short}</h2>
        <p className="mt-1 font-mono text-[11px] break-all text-[var(--map-muted)]">{workspace.dir}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => actions.onNavigate(ROUTES.WORKSPACE(workspace.name))}
            className={cn(
              action,
              "border-transparent bg-[var(--map-ink)] text-[var(--map-card)] hover:bg-[var(--map-ink)] hover:opacity-85",
            )}
          >
            <NetworkIcon className="size-3.5" /> Open workspace
          </button>
        </div>
      </>
    );
    body = (
      <>
        <Section title="Uses code from" count={uses.length}>
          {uses.length ? (
            uses.map(workspaceLine)
          ) : (
            <p className="px-2 text-[12.5px] text-[var(--map-subtle)]">No other workspace.</p>
          )}
        </Section>
        <Section title="Used by" count={usedBy.length}>
          {usedBy.length ? (
            usedBy.map(workspaceLine)
          ) : (
            <p className="px-2 text-[12.5px] text-[var(--map-subtle)]">No other workspace.</p>
          )}
        </Section>
        {topSymbols.length ? (
          <Section title="Most used elsewhere">
            {topSymbols.map(({ symbol, usedBy: count }) => (
              <SymbolLine
                key={symbol.id}
                symbol={symbol}
                detail={`${count} places in other workspaces`}
                onPick={() => actions.onPickSymbol(symbol.id)}
              />
            ))}
          </Section>
        ) : null}
        <Section title="Libraries" count={external.length}>
          <div className="flex flex-wrap gap-1.5 px-2">
            {external.slice(0, 30).map((item) => (
              <span
                key={item.name}
                className="rounded-md border border-[var(--map-line)] px-2 py-0.5 font-mono text-[11px] text-[var(--map-muted)]"
              >
                {item.name}
              </span>
            ))}
            {!external.length ? <p className="text-[12.5px] text-[var(--map-subtle)]">None.</p> : null}
          </div>
        </Section>
      </>
    );
  }

  return (
    <aside
      aria-label="Details"
      className="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] shadow-[0_8px_30px_-12px_rgba(0,0,0,0.18)]"
    >
      <div className="relative px-5 pt-4 pb-4">
        <button
          type="button"
          onClick={actions.onClose}
          aria-label="Close details"
          className="absolute top-3 right-3 grid size-7 place-items-center rounded-md text-[var(--map-muted)] transition-colors hover:bg-[var(--map-card-head)] hover:text-[var(--map-ink)]"
        >
          <CloseIcon className="size-4" />
        </button>
        <div className="pr-8">{header}</div>
      </div>
      {code ? (
        <div
          role="tablist"
          aria-label="Detail view"
          className="flex gap-1 border-t border-[var(--map-line)] px-4 pt-2"
        >
          {(["links", "code"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={actions.tab === tab}
              onClick={() => actions.onTab(tab)}
              className={cn(
                "-mb-px border-b-2 px-2.5 pt-1 pb-2 text-[13px] font-medium transition-colors",
                actions.tab === tab
                  ? "border-[var(--map-ink)] text-[var(--map-ink)]"
                  : "border-transparent text-[var(--map-muted)] hover:text-[var(--map-ink)]",
              )}
            >
              {tab === "links" ? "Links" : "Code"}
            </button>
          ))}
        </div>
      ) : null}
      {code && actions.tab === "code" ? (
        <div className="flex min-h-0 flex-1 flex-col border-t border-[var(--map-line)]">{code}</div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
      )}
    </aside>
  );
}
