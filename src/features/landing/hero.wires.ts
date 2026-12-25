import { HERO_CARD, WIDE, type HeroCard, type HeroRow } from "./hero.constants";

type Point = readonly [number, number];

export interface Wire {
  id: string;
  card: string;
  kind: HeroRow["kind"];
  side: "left" | "right";
  cardEnd: Point;
  nodeEnd: Point;
}

const RADIUS = 12;
const PORT_GAP = 26;

export const cardKey = (card: HeroCard): string => `${card.folder}/${card.file}`;

const across = ([x1, y1]: Point, [x2, y2]: Point): string => {
  const middle = (x1 + x2) / 2;
  const bend = Math.min(RADIUS, Math.abs(y2 - y1) / 2, Math.abs(x2 - x1) / 2);
  const along = Math.sign(x2 - x1) * bend;
  const turn = Math.sign(y2 - y1) * bend;
  return [
    `M${x1} ${y1}`,
    `H${middle - along}`,
    `Q${middle} ${y1} ${middle} ${y1 + turn}`,
    `V${y2 - turn}`,
    `Q${middle} ${y2} ${middle + along} ${y2}`,
    `H${x2}`,
  ].join("");
};

export const wirePath = (wire: Wire, dx = 0, dy = 0): string => {
  const cardEnd: Point = [wire.cardEnd[0] + dx, wire.cardEnd[1] + dy];
  return wire.side === "left" ? across(cardEnd, wire.nodeEnd) : across(wire.nodeEnd, cardEnd);
};

const toWires = (cards: ReadonlyArray<HeroCard>, side: Wire["side"]): Wire[] =>
  cards.flatMap((card) =>
    card.rows.map((row, index) => ({
      id: row.id,
      card: cardKey(card),
      kind: row.kind,
      side,
      cardEnd: [
        side === "left" ? card.x + HERO_CARD.WIDTH : card.x,
        card.y + HERO_CARD.HEADER + HERO_CARD.ROW * (index + 0.5),
      ],
      nodeEnd: [side === "left" ? WIDE.NODE_LEFT : WIDE.NODE_RIGHT, card.port + index * PORT_GAP],
    })),
  );

export const toWideWires = (left: ReadonlyArray<HeroCard>, right: ReadonlyArray<HeroCard>): Wire[] => [
  ...toWires(left, "left"),
  ...toWires(right, "right"),
];
