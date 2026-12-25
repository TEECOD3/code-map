import * as React from "react";
import type { Card } from "../graph.types";

export interface CanvasActions {
  selectedId: string | null;
  related: ReadonlySet<string>;
  connected: ReadonlySet<string>;
  onRow: (id: string) => void;
  onRowOpen: (id: string) => void;
  onCard: (card: Card) => void;
  onCardOpen: (card: Card) => void;
}

export const CanvasContext = React.createContext<CanvasActions | null>(null);

export function useCanvasActions(): CanvasActions {
  const actions = React.useContext(CanvasContext);
  if (!actions) throw new Error("useCanvasActions must be used inside a FlowCanvas");
  return actions;
}
