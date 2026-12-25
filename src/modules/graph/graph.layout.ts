import dagre from "@dagrejs/dagre";
import type { Card, CardLink } from "./graph.types";

export const layoutCards = (cards: Card[], links: ReadonlyArray<CardLink>): Card[] => {
  const linked = new Set<string>();
  for (const link of links) {
    if (link.source !== link.target) {
      linked.add(link.source);
      linked.add(link.target);
    }
  }

  const graph = new dagre.graphlib.Graph({ multigraph: false });
  graph.setGraph({ rankdir: "LR", nodesep: 36, ranksep: 120, marginx: 40, marginy: 40 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const card of cards)
    if (linked.has(card.id)) graph.setNode(card.id, { width: card.width, height: card.height });
  for (const link of links) if (link.source !== link.target) graph.setEdge(link.source, link.target);
  if (linked.size) dagre.layout(graph);

  let bottom = 0;
  let left = Infinity;
  const placed = cards.map((card) => {
    if (!linked.has(card.id)) return card;
    const node = graph.node(card.id);
    const x = node.x - card.width / 2;
    const y = node.y - card.height / 2;
    bottom = Math.max(bottom, y + card.height);
    left = Math.min(left, x);
    return { ...card, x, y };
  });

  const loose = placed.filter((card) => !linked.has(card.id));
  if (!loose.length) return placed;
  const gap = 32;
  const columns = Math.max(3, Math.min(8, Math.ceil(Math.sqrt(loose.length * 1.6))));
  const startX = Number.isFinite(left) ? left : 40;
  const startY = linked.size ? bottom + 120 : 40;
  const columnHeights = Array.from({ length: columns }, () => startY);
  const positions = new Map<string, { x: number; y: number }>();
  for (const card of loose) {
    const column = columnHeights.indexOf(Math.min(...columnHeights));
    positions.set(card.id, { x: startX + column * (card.width + gap), y: columnHeights[column]! });
    columnHeights[column] = columnHeights[column]! + card.height + gap;
  }
  return placed.map((card) => (positions.has(card.id) ? { ...card, ...positions.get(card.id)! } : card));
};

export const layoutOverview = (
  cards: Card[],
  groupOf: (id: string) => string,
  isPackage: (id: string) => boolean,
): Card[] => {
  const gapX = 48;
  const gapY = 28;
  const groups = new Map<string, Card[]>();
  for (const card of cards) {
    if (isPackage(card.id)) continue;
    const group = groupOf(card.id);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(card);
  }
  const ordered = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const perRow = Math.max(4, Math.ceil(Math.sqrt(ordered.length * 2.2)));
  const width = Math.max(...cards.map((card) => card.width), 0);
  const positions = new Map<string, { x: number; y: number }>();
  let top = 40;
  for (let start = 0; start < ordered.length; start += perRow) {
    let rowBottom = top;
    ordered.slice(start, start + perRow).forEach(([, members], column) => {
      let y = top;
      for (const card of members) {
        positions.set(card.id, { x: 40 + column * (width + gapX), y });
        y += card.height + gapY;
      }
      rowBottom = Math.max(rowBottom, y);
    });
    top = rowBottom + 60;
  }
  const packages = cards.filter((card) => isPackage(card.id));
  const rowWidth = Math.min(perRow, ordered.length) * (width + gapX) - gapX;
  const packagesWidth = packages.length * (width + gapX) - gapX;
  let x = 40 + Math.max(0, (rowWidth - packagesWidth) / 2);
  const packagesTop = top + 80;
  for (const card of packages) {
    positions.set(card.id, { x, y: packagesTop });
    x += width + gapX;
  }
  return cards.map((card) => ({ ...card, ...(positions.get(card.id) ?? { x: card.x, y: card.y }) }));
};
