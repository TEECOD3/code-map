import * as React from "react";
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type Edge,
} from "@xyflow/react";
import { ExpandIcon, MinusIcon, PlusIcon } from "teecode-ui/icons";
import { CARD_HANDLE } from "../graph.constants";
import type { CanvasModel, Card, CardLink } from "../graph.types";
import { CanvasContext, type CanvasActions } from "./CanvasContext";
import { CardNode, type CardNodeType } from "./CardNode";

const NODE_TYPES = { card: CardNode };

const EDGE_STYLE: Record<CardLink["kind"], React.CSSProperties> = {
  renders: { strokeWidth: 1.4 },
  calls: { strokeWidth: 1.2 },
  uses: { strokeWidth: 1.1, strokeDasharray: "4 4" },
  depends: { strokeWidth: 1.3 },
};

function ZoomControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const button =
    "grid size-9 place-items-center text-[var(--map-muted)] transition-colors hover:bg-[var(--map-card-head)] hover:text-[var(--map-ink)]";
  return (
    <div className="absolute right-3 bottom-6 z-10 flex overflow-hidden rounded-lg border border-[var(--map-line)] bg-[var(--map-card)] shadow-sm">
      <button
        type="button"
        aria-label="Zoom in"
        onClick={() => void zoomIn({ duration: 200 })}
        className={button}
      >
        <PlusIcon className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Zoom out"
        onClick={() => void zoomOut({ duration: 200 })}
        className={`${button} border-x border-[var(--map-line)]`}
      >
        <MinusIcon className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Fit to screen"
        onClick={() => void fitView({ padding: 0.12, duration: 300 })}
        className={button}
      >
        <ExpandIcon className="size-4" />
      </button>
    </div>
  );
}

const READABLE_ZOOM = 0.7;
const EMBEDDED_ZOOM = 0.55;
const CHROME_TOP = 140;
const EDGE_GAP = 24;

function FitOnChange({
  model,
  rightInset,
  topInset,
  readableZoom,
}: {
  model: CanvasModel;
  rightInset: number;
  topInset: number;
  readableZoom: number;
}) {
  const { setViewport } = useReactFlow();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!model.cards.length || !width || !height) return;
      const minX = Math.min(...model.cards.map((card) => card.x));
      const maxX = Math.max(...model.cards.map((card) => card.x + card.width));
      const minY = Math.min(...model.cards.map((card) => card.y));
      const maxY = Math.max(...model.cards.map((card) => card.y + card.height));
      const usableWidth = width - (width > 900 ? rightInset : 0);
      const fitZoom = Math.min(usableWidth / (maxX - minX + 120), (height - topInset) / (maxY - minY + 80));
      if (fitZoom >= readableZoom) {
        const usableHeight = height - topInset - EDGE_GAP * 2;
        const zoom = Math.min(fitZoom, 1.1);
        const x = 40 + (usableWidth - 80 - (maxX - minX) * zoom) / 2 - minX * zoom;
        const y = topInset + EDGE_GAP + (usableHeight - (maxY - minY) * zoom) / 2 - minY * zoom;
        void setViewport({ x, y, zoom }, { duration: 350 });
        return;
      }
      const firstScreen = minY + (height - topInset) / readableZoom;
      const firstX = Math.min(...model.cards.filter((card) => card.y < firstScreen).map((card) => card.x));
      const focus = model.cards.find((card) => card.rows.some((row) => row.focus));
      const anchorY = focus ? focus.y + focus.height / 2 - (height - topInset) / 2 / readableZoom : minY;
      const anchorX = focus ? focus.x + focus.width / 2 - usableWidth / 2 / readableZoom : firstX;
      void setViewport(
        {
          x: 32 - anchorX * readableZoom,
          y: topInset + EDGE_GAP - anchorY * readableZoom,
          zoom: readableZoom,
        },
        { duration: 350 },
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [model, rightInset, topInset, readableZoom, width, height, setViewport]);
  return null;
}

export interface FlowCanvasProps {
  model: CanvasModel;
  selectedId: string | null;
  onRow: (id: string) => void;
  onRowOpen: (id: string) => void;
  onCard: (card: Card) => void;
  onCardOpen: (card: Card) => void;
  onBackgroundClick: () => void;
  rightInset?: number;
  embedded?: boolean;
}

export function FlowCanvas({
  model,
  selectedId,
  onRow,
  onRowOpen,
  onCard,
  onCardOpen,
  onBackgroundClick,
  rightInset = 0,
  embedded = false,
}: FlowCanvasProps) {
  const nodes = React.useMemo<CardNodeType[]>(
    () =>
      model.cards.map((card) => ({
        id: card.id,
        type: "card",
        position: { x: card.x, y: card.y },
        data: { card },
        draggable: true,
        selectable: false,
        width: card.width,
        height: card.height,
      })),
    [model],
  );

  const connected = React.useMemo(() => {
    const handles = new Set<string>();
    for (const link of model.links) {
      handles.add(
        link.sourceHandle.startsWith(CARD_HANDLE) ? `${link.source}:${link.sourceHandle}` : link.sourceHandle,
      );
      handles.add(
        link.targetHandle.startsWith(CARD_HANDLE) ? `${link.target}:${link.targetHandle}` : link.targetHandle,
      );
    }
    return handles;
  }, [model]);

  const related = React.useMemo(() => {
    const ids = new Set<string>();
    if (!selectedId) return ids;
    for (const link of model.links) {
      const touches =
        link.ends.includes(selectedId) || link.source === selectedId || link.target === selectedId;
      if (!touches) continue;
      for (const end of link.ends) ids.add(end);
      ids.add(link.source);
      ids.add(link.target);
    }
    return ids;
  }, [model, selectedId]);

  const edges = React.useMemo<Edge[]>(
    () =>
      model.links.map((link) => {
        const active =
          selectedId !== null &&
          (link.ends.includes(selectedId) || link.source === selectedId || link.target === selectedId);
        const dimmed = selectedId !== null && !active;
        return {
          id: link.id,
          source: link.source,
          target: link.target,
          sourceHandle: link.sourceHandle,
          targetHandle: link.targetHandle,
          type: "smoothstep",
          pathOptions: { borderRadius: 10, offset: 18 },
          animated: active,
          zIndex: active ? 10 : 0,
          label: link.kind === "depends" && link.count > 1 ? String(link.count) : undefined,
          labelStyle: { fontFamily: "var(--font-mono)", fontSize: 10, fill: "var(--map-muted)" },
          labelBgStyle: { fill: "var(--map-canvas)" },
          labelBgPadding: [4, 2] as [number, number],
          style: {
            ...EDGE_STYLE[link.kind],
            stroke: active ? "var(--map-edge-active)" : "var(--map-edge)",
            opacity: dimmed ? 0.18 : 1,
          },
        };
      }),
    [model, selectedId],
  );

  const actions = React.useMemo<CanvasActions>(
    () => ({ selectedId, related, connected, onRow, onRowOpen, onCard, onCardOpen }),
    [selectedId, related, connected, onRow, onRowOpen, onCard, onCardOpen],
  );

  return (
    <CanvasContext.Provider value={actions}>
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onPaneClick={onBackgroundClick}
          minZoom={0.05}
          maxZoom={2}
          nodesConnectable={false}
          elementsSelectable={false}
          onlyRenderVisibleElements
          zoomOnScroll={!embedded}
          preventScrolling={!embedded}
          proOptions={{ hideAttribution: false }}
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1.4} color="var(--map-dot)" />
          {embedded ? null : <ZoomControls />}
          {!embedded && model.cards.length > 16 ? (
            <MiniMap
              pannable
              zoomable
              position="bottom-left"
              nodeColor="var(--map-edge)"
              nodeStrokeColor="var(--map-edge)"
              maskColor="color-mix(in srgb, var(--map-canvas) 70%, transparent)"
              bgColor="var(--map-card)"
              className="!m-3 hidden overflow-hidden md:block rounded-lg border border-[var(--map-line)]"
              style={{ width: 180, height: 120 }}
            />
          ) : null}
          <FitOnChange
            model={model}
            rightInset={rightInset}
            topInset={embedded ? 0 : CHROME_TOP}
            readableZoom={embedded ? EMBEDDED_ZOOM : READABLE_ZOOM}
          />
        </ReactFlow>
      </ReactFlowProvider>
    </CanvasContext.Provider>
  );
}
