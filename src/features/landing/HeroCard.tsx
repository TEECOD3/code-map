import type * as React from "react";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/utils/cn";
import { AppLink } from "./AppLink";
import { HERO_CARD, type HeroCard as HeroCardData } from "./hero.constants";

export interface HeroCardProps extends React.HTMLAttributes<HTMLDivElement> {
  card: HeroCardData;
  order: number;
  onActive?: (active: boolean) => void;
}

export function HeroCard({ card, order, className, style, onActive, ...props }: HeroCardProps) {
  const [dx, dy, turn] = card.drift;
  const motion = { "--dx": `${dx}px`, "--dy": `${dy}px`, "--turn": `${turn}deg`, "--order": order };
  return (
    <div
      {...props}
      className={cn(
        "hero-card overflow-hidden rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] text-left transition-colors hover:border-[var(--map-edge)]",
        className,
      )}
      style={{ ...motion, ...style } as React.CSSProperties}
      onPointerEnter={() => onActive?.(true)}
      onPointerLeave={() => onActive?.(false)}
      onFocus={() => onActive?.(true)}
      onBlur={() => onActive?.(false)}
    >
      <div
        className="flex flex-col justify-center border-b border-[var(--map-line)] bg-[var(--map-card-head)] px-3.5 font-mono"
        style={{ height: HERO_CARD.HEADER }}
      >
        <span className="truncate text-[12.5px] leading-tight font-semibold">{card.file}</span>
        <span className="truncate text-[10.5px] leading-tight text-[var(--map-subtle)]">{card.folder}</span>
      </div>
      {card.rows.map((row) => (
        <AppLink
          key={row.id}
          href={ROUTES.FOCUS(row.id)}
          className="flex items-center gap-2 px-3.5 font-mono text-[12px] -outline-offset-2 transition-colors hover:bg-[var(--map-card-head)]"
          style={{ height: HERO_CARD.ROW }}
        >
          <span
            className="size-1.5 shrink-0 rounded-full"
            style={{ background: `var(--map-kind-${row.kind})` }}
            aria-hidden
          />
          <span className="truncate">{row.name}</span>
        </AppLink>
      ))}
    </div>
  );
}
