import * as React from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { ArrowUpRightIcon } from "teecode-ui/icons";
import { cn } from "@/utils/cn";
import { CARD_HANDLE, IN, KIND_COLOR, KIND_LABEL, OUT } from "../graph.constants";
import type { Card, CardRow } from "../graph.types";
import { useCanvasActions } from "./CanvasContext";

export type CardNodeType = Node<{ card: Card }, "card">;

function RowHandles({ id, connected }: { id: string; connected: ReadonlySet<string> }) {
  return (
    <>
      <Handle
        type="target"
        position={Position.Left}
        id={id + IN}
        isConnectable={false}
        className={cn("map-handle", !connected.has(id + IN) && "map-handle-hidden")}
      />
      <Handle
        type="source"
        position={Position.Right}
        id={id + OUT}
        isConnectable={false}
        className={cn("map-handle", !connected.has(id + OUT) && "map-handle-hidden")}
      />
    </>
  );
}

function Row({ row, cardId }: { row: CardRow; cardId: string }) {
  const { selectedId, related, connected, onRow, onRowOpen } = useCanvasActions();
  const selected = selectedId === row.id;
  const isRelated = !selected && related.has(row.id);
  return (
    <div
      role={row.interactive ? "button" : undefined}
      tabIndex={row.interactive ? 0 : undefined}
      data-row={row.id}
      data-card={cardId}
      onClick={row.interactive ? () => onRow(row.id) : undefined}
      onDoubleClick={row.interactive ? () => onRowOpen(row.id) : undefined}
      onKeyDown={
        row.interactive
          ? (event) => event.key === "Enter" && (event.shiftKey ? onRowOpen(row.id) : onRow(row.id))
          : undefined
      }
      className={cn(
        "relative flex h-8 items-center justify-between gap-3 border-b border-[var(--map-row-line)] px-4 last:border-b-0",
        row.interactive && "cursor-pointer hover:bg-[var(--map-card-head)]",
        selected && "bg-[var(--map-focus)] hover:bg-[var(--map-focus)]",
        isRelated && "bg-[var(--map-card-head)]",
        row.focus && "shadow-[inset_3px_0_0_var(--map-edge-active)]",
      )}
    >
      <span
        className={cn(
          "truncate font-mono text-[12.5px]",
          row.interactive
            ? row.exported === false
              ? "text-[var(--map-muted)]"
              : "text-[var(--map-ink)]"
            : "text-[var(--map-muted)]",
          (selected || row.focus) && "font-semibold text-[var(--map-ink)]",
        )}
      >
        {row.name}
      </span>
      {row.meta ? (
        <span className="shrink-0 font-mono text-[11.5px] text-[var(--map-ink)]">{row.meta}</span>
      ) : row.kind ? (
        <span className="shrink-0 font-mono text-[11px]" style={{ color: KIND_COLOR[row.kind] }}>
          {KIND_LABEL[row.kind]}
        </span>
      ) : null}
      {row.interactive || connected.has(row.id + IN) || connected.has(row.id + OUT) ? (
        <RowHandles id={row.id} connected={connected} />
      ) : null}
    </div>
  );
}

export const CardNode = React.memo(function CardNode({ data }: NodeProps<CardNodeType>) {
  const { card } = data;
  const { selectedId, related, connected, onCard, onCardOpen } = useCanvasActions();
  const selected = selectedId === card.id;
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border bg-[var(--map-card)] shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] transition-[border-color,box-shadow] duration-150",
        selected
          ? "border-[var(--map-edge-active)]"
          : related.has(card.id)
            ? "border-[var(--map-edge)]"
            : "border-[var(--map-line)]",
        card.tone === "external" && "border-dashed",
      )}
      style={{ width: card.width }}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => onCard(card)}
        onDoubleClick={() => onCardOpen(card)}
        onKeyDown={(event) => event.key === "Enter" && onCard(card)}
        className="relative flex h-12 cursor-pointer items-center gap-2 border-b border-[var(--map-line)] bg-[var(--map-card-head)] px-4"
      >
        <span className="font-mono text-[13px] text-[var(--map-subtle)]">/</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-mono text-[13px] leading-tight font-semibold text-[var(--map-ink)]">
            {card.title}
          </span>
          <span className="block truncate font-mono text-[10.5px] leading-tight text-[var(--map-subtle)]">
            {card.subtitle}
          </span>
        </span>
        {card.opens?.type === "workspace" ? (
          <button
            type="button"
            aria-label={`Open ${card.title}`}
            onClick={(event) => {
              event.stopPropagation();
              onCardOpen(card);
            }}
            className="nodrag grid size-7 shrink-0 place-items-center rounded-md text-[var(--map-muted)] transition-colors hover:bg-[var(--map-line)] hover:text-[var(--map-ink)]"
          >
            <ArrowUpRightIcon className="size-4" />
          </button>
        ) : null}
        <Handle
          type="target"
          position={Position.Left}
          id={CARD_HANDLE + IN}
          isConnectable={false}
          className={cn(
            "map-handle",
            !connected.has(card.id + ":" + CARD_HANDLE + IN) && "map-handle-hidden",
          )}
        />
        <Handle
          type="source"
          position={Position.Right}
          id={CARD_HANDLE + OUT}
          isConnectable={false}
          className={cn(
            "map-handle",
            !connected.has(card.id + ":" + CARD_HANDLE + OUT) && "map-handle-hidden",
          )}
        />
      </div>
      <div>
        {card.rows.length ? (
          card.rows.map((row) => <Row key={row.id} row={row} cardId={card.id} />)
        ) : (
          <div className="flex h-8 items-center px-4 font-mono text-[12px] text-[var(--map-subtle)]">
            nothing to show
          </div>
        )}
      </div>
    </div>
  );
});
