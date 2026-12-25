import type { NodeKind } from "@/modules/graph/graph.types";

export interface HeroRow {
  name: string;
  kind: Extract<NodeKind, "component" | "hook" | "function">;
  id: string;
}

export interface HeroCard {
  file: string;
  folder: string;
  rows: ReadonlyArray<HeroRow>;
  x: number;
  y: number;
  port: number;
  drift: readonly [number, number, number];
}

export const HERO_CARD = { WIDTH: 214, HEADER: 46, ROW: 32 } as const;

export const WIDE = { WIDTH: 1440, HEIGHT: 620, NODE_LEFT: 380, NODE_RIGHT: 1060 } as const;

const page = "app/(website)/(product)";

const HOME: HeroRow = {
  name: "Home",
  kind: "component",
  id: "app/(website)/(Homepage)/page.tsx#Home",
};
const GRID: HeroRow = {
  name: "ProductGrid",
  kind: "component",
  id: "components/product-grid.tsx#ProductGrid",
};
const CHECKOUT: HeroRow = {
  name: "CheckoutPage",
  kind: "component",
  id: `${page}/(cart-page)/checkout/page.tsx#CheckoutPage`,
};
const CART: HeroRow = { name: "useCartStore", kind: "hook", id: "stores/cart.ts#useCartStore" };
const SUBTOTAL: HeroRow = { name: "selectSubtotal", kind: "function", id: "stores/cart.ts#selectSubtotal" };
const FILTER: HeroRow = {
  name: "filterAndSortProducts",
  kind: "function",
  id: "data/products.ts#filterAndSortProducts",
};
const TOAST: HeroRow = { name: "useToast", kind: "hook", id: "components/ui/use-toast.ts#useToast" };
const BUTTON: HeroRow = { name: "Button", kind: "component", id: "components/ui/button.tsx#Button" };

export const LEFT_CARDS: ReadonlyArray<HeroCard> = [
  { file: "page.tsx", folder: "app", rows: [HOME], x: 102, y: 74, port: 190, drift: [-70, -50, -7] },
  {
    file: "product-grid.tsx",
    folder: "components",
    rows: [GRID],
    x: 84,
    y: 262,
    port: 300,
    drift: [-90, 20, 5],
  },
  {
    file: "page.tsx",
    folder: "app/checkout",
    rows: [CHECKOUT],
    x: 108,
    y: 450,
    port: 410,
    drift: [-60, 70, -5],
  },
];

export const RIGHT_CARDS: ReadonlyArray<HeroCard> = [
  {
    file: "cart.ts",
    folder: "stores",
    rows: [CART, SUBTOTAL],
    x: 1122,
    y: 26,
    port: 170,
    drift: [80, -60, 6],
  },
  { file: "products.ts", folder: "data", rows: [FILTER], x: 1142, y: 184, port: 260, drift: [100, -10, -6] },
  {
    file: "use-toast.ts",
    folder: "components/ui",
    rows: [TOAST],
    x: 1112,
    y: 318,
    port: 350,
    drift: [70, 40, 5],
  },
  {
    file: "button.tsx",
    folder: "components/ui",
    rows: [BUTTON],
    x: 1136,
    y: 466,
    port: 440,
    drift: [90, 80, -7],
  },
];

export const NARROW_ABOVE = [LEFT_CARDS[0]!, LEFT_CARDS[1]!] as const;
export const NARROW_BELOW = [RIGHT_CARDS[2]!, RIGHT_CARDS[3]!] as const;
