import * as React from "react";
import { useReducedMotion } from "teecode-hooks";
import { wirePath, type Wire } from "./hero.wires";

const STIFFNESS = 210;
const DAMPING = 13;
const DRAG_THRESHOLD = 4;
const MAX_STEP = 1 / 30;

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Grab {
  key: string;
  pointerId: number;
  startX: number;
  startY: number;
  fromX: number;
  fromY: number;
  moved: boolean;
}

const isAtRest = (body: Body): boolean =>
  Math.hypot(body.x, body.y) < 0.2 && Math.hypot(body.vx, body.vy) < 4;

const spring = (body: Body, seconds: number): void => {
  body.vx += (-STIFFNESS * body.x - DAMPING * body.vx) * seconds;
  body.vy += (-STIFFNESS * body.y - DAMPING * body.vy) * seconds;
  body.x += body.vx * seconds;
  body.y += body.vy * seconds;
};

export function useElasticCards(wires: ReadonlyArray<Wire>) {
  const stage = React.useRef<HTMLDivElement>(null);
  const bodies = React.useRef(new Map<string, Body>());
  const grab = React.useRef<Grab | null>(null);
  const frame = React.useRef(0);
  const [held, setHeld] = React.useState<string | null>(null);
  const reducedMotion = useReducedMotion();

  const paint = (key: string, body: Body) => {
    const root = stage.current;
    if (!root) return;
    const card = root.querySelector<HTMLElement>(`[data-hero-card="${key}"]`);
    if (card) card.style.translate = `${body.x}px ${body.y}px`;
    for (const wire of wires) {
      if (wire.card !== key) continue;
      const group = root.querySelector(`[data-hero-wire="${CSS.escape(wire.id)}"]`);
      const path = wirePath(wire, body.x, body.y);
      group?.querySelectorAll("path").forEach((element) => element.setAttribute("d", path));
      group?.querySelector("[data-card-end]")?.setAttribute("transform", `translate(${body.x} ${body.y})`);
    }
  };

  const settle = () => {
    cancelAnimationFrame(frame.current);
    let last = performance.now();
    const tick = (now: number) => {
      const seconds = Math.min((now - last) / 1000, MAX_STEP);
      last = now;
      for (const [key, body] of bodies.current) {
        if (grab.current?.key === key) continue;
        spring(body, seconds);
        if (isAtRest(body)) {
          bodies.current.delete(key);
          paint(key, { x: 0, y: 0, vx: 0, vy: 0 });
        } else paint(key, body);
      }
      const isMoving = [...bodies.current.keys()].some((key) => key !== grab.current?.key);
      if (isMoving) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  React.useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const release = (event: React.PointerEvent<HTMLElement>) => {
    const current = grab.current;
    if (!current || current.pointerId !== event.pointerId) return;
    grab.current = null;
    setHeld(null);
    if (!current.moved) return;
    window.addEventListener("click", stopClick, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", stopClick, { capture: true }), 0);
    if (reducedMotion) {
      bodies.current.delete(current.key);
      paint(current.key, { x: 0, y: 0, vx: 0, vy: 0 });
      return;
    }
    settle();
  };

  const cardProps = (key: string) => ({
    "data-hero-card": key,
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || grab.current) return;
      const body = bodies.current.get(key);
      grab.current = {
        key,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        fromX: body?.x ?? 0,
        fromY: body?.y ?? 0,
        moved: false,
      };
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const current = grab.current;
      if (!current || current.key !== key || current.pointerId !== event.pointerId) return;
      const dx = event.clientX - current.startX;
      const dy = event.clientY - current.startY;
      if (!current.moved) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        current.moved = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        setHeld(key);
      }
      const body = { x: current.fromX + dx, y: current.fromY + dy, vx: 0, vy: 0 };
      bodies.current.set(key, body);
      paint(key, body);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onDragStart: (event: React.DragEvent) => event.preventDefault(),
  });

  return { stage, held, cardProps };
}

const stopClick = (event: MouseEvent): void => {
  event.preventDefault();
  event.stopPropagation();
};
