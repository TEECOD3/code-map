import * as React from "react";
import { FolderIcon, LockIcon } from "teecode-ui/icons";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/utils/cn";
import { AppLink } from "./AppLink";
import { HeroCard } from "./HeroCard";
import { HERO_CARD, LEFT_CARDS, NARROW_ABOVE, NARROW_BELOW, RIGHT_CARDS, WIDE } from "./hero.constants";
import { cardKey, toWideWires, wirePath } from "./hero.wires";
import { primaryButton, secondaryButton } from "./landing.styles";
import { useElasticCards } from "./useElasticCards";

const WIRES = toWideWires(LEFT_CARDS, RIGHT_CARDS);
const WIDE_CARDS = [...LEFT_CARDS, ...RIGHT_CARDS];

function WideMap() {
  const [hovered, setHovered] = React.useState<string | null>(null);
  const { stage, held, cardProps } = useElasticCards(WIRES);
  const active = held ?? hovered;

  return (
    <div
      ref={stage}
      className="pointer-events-none absolute top-0 left-1/2 hidden -translate-x-1/2 min-[1270px]:block"
      style={{ width: WIDE.WIDTH, height: WIDE.HEIGHT }}
    >
      <svg
        viewBox={`0 0 ${WIDE.WIDTH} ${WIDE.HEIGHT}`}
        className="absolute inset-0 size-full overflow-visible"
        fill="none"
        data-active={active !== null || undefined}
        aria-hidden
      >
        {WIRES.map((wire, index) => (
          <g
            key={wire.id}
            className="hero-wire"
            data-hero-wire={wire.id}
            data-lit={active === wire.card || undefined}
            style={{ "--order": index, "--wire": `var(--map-kind-${wire.kind})` } as React.CSSProperties}
          >
            <path d={wirePath(wire)} pathLength={100} className="hero-line" />
            <path d={wirePath(wire)} pathLength={100} className="hero-pulse" />
            <circle cx={wire.nodeEnd[0]} cy={wire.nodeEnd[1]} r={3.5} className="hero-port" />
            <circle data-card-end cx={wire.cardEnd[0]} cy={wire.cardEnd[1]} r={3.5} className="hero-port" />
          </g>
        ))}
      </svg>
      {WIDE_CARDS.map((card, index) => {
        const key = cardKey(card);
        return (
          <HeroCard
            key={key}
            {...cardProps(key)}
            card={card}
            order={index}
            className={cn(
              "pointer-events-auto absolute touch-none select-none",
              held === key ? "z-10 cursor-grabbing shadow-2xl" : "cursor-grab",
            )}
            style={{ left: card.x, top: card.y, width: HERO_CARD.WIDTH }}
            onActive={(on) => setHovered(on ? key : null)}
          />
        );
      })}
    </div>
  );
}

const NARROW_WIRES = [
  "M80 0V18Q80 28 90 28H120Q130 28 130 38V56",
  "M260 0V18Q260 28 250 28H220Q210 28 210 38V56",
];

function NarrowRow({
  cards,
  below = false,
}: {
  cards: typeof NARROW_ABOVE | typeof NARROW_BELOW;
  below?: boolean;
}) {
  const wires = (
    <svg viewBox="0 0 340 56" className={below ? "w-full rotate-180" : "w-full"} fill="none" aria-hidden>
      {NARROW_WIRES.map((path, index) => (
        <g
          key={path}
          className="hero-wire"
          style={
            {
              "--order": index + (below ? 2 : 0),
              "--wire": `var(--map-kind-${cards[below ? 1 - index : index]!.rows[0]!.kind})`,
            } as React.CSSProperties
          }
        >
          <path d={path} pathLength={100} className="hero-line" />
          <path d={path} pathLength={100} className={below ? "hero-pulse hero-pulse-back" : "hero-pulse"} />
        </g>
      ))}
    </svg>
  );
  return (
    <div className="mx-auto w-full max-w-[340px] min-[1270px]:hidden">
      {below ? wires : null}
      <div className="grid grid-cols-2 gap-5">
        {cards.map((card, index) => (
          <HeroCard key={cardKey(card)} card={card} order={index + (below ? 2 : 0)} />
        ))}
      </div>
      {below ? null : wires}
    </div>
  );
}

export function Hero({ onOpen }: { onOpen: () => void }) {
  return (
    <section className="hero relative overflow-hidden px-[clamp(1rem,4vw,1.5rem)] pt-6 min-[1270px]:h-[644px] min-[1270px]:pt-0">
      <div className="hero-dots absolute inset-0" aria-hidden />
      <NarrowRow cards={NARROW_ABOVE} />
      <div className="hero-node relative mx-auto flex max-w-[680px] flex-col rounded-[22px] border border-[var(--map-edge)] bg-[var(--map-canvas)] min-[1270px]:top-[70px] min-[1270px]:h-[460px]">
        <p className="flex justify-between border-b border-[var(--map-line)] px-5 py-3 font-mono text-[12.5px] text-[var(--map-muted)]">
          <span>
            <span className="text-[var(--map-subtle)]">/</span> your-project
          </span>
          <span className="hidden text-[var(--map-subtle)] min-[1270px]:inline motion-reduce:hidden">
            pull a file, it snaps back
          </span>
        </p>
        <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center sm:px-10">
          <h1 className="text-[clamp(2.35rem,9.2vw,4.25rem)] leading-[1.02] font-semibold tracking-[-0.05em] text-balance">
            See how your code fits together
          </h1>
          <p className="mt-5 max-w-lg text-[16.5px] leading-relaxed text-[var(--map-muted)] text-balance">
            Open a TypeScript or JavaScript project and get a map of every page, component and hook, with a
            line for each place one uses another.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={onOpen} className={primaryButton}>
              <FolderIcon className="size-4" /> Open your project
            </button>
            <AppLink href={ROUTES.OVERVIEW} className={secondaryButton}>
              Look around a sample
            </AppLink>
          </div>
          <p className="mt-4 inline-flex items-center gap-1.5 text-[13px] text-[var(--map-subtle)]">
            <LockIcon className="size-3.5" /> Your code never leaves your browser.
          </p>
        </div>
      </div>
      <NarrowRow cards={NARROW_BELOW} below />
      <WideMap />
    </section>
  );
}
