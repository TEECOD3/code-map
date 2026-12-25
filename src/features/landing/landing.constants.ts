export const STEPS = [
  {
    title: "Pick a folder",
    text: "Choose your project or drop it in. Dependencies and build files are skipped.",
  },
  {
    title: "Follow the lines",
    text: "Click any name for what it uses and what uses it. Press ⌘K to jump straight to one.",
  },
  {
    title: "Fix it there",
    text: "Read and edit the file beside the map. In Chrome and Edge, saving writes to your disk.",
  },
] as const;

export const FRAMEWORKS = ["Next.js", "Remix", "TanStack Router", "React Router", "Expo Router"] as const;

export const STARTING_POINTS = [
  { id: "components/product-card.tsx#ProductCard", label: "ProductCard" },
  { id: "stores/cart.ts#useCartStore", label: "useCartStore" },
  { id: "components/ui/use-toast.ts#useToast", label: "useToast" },
  { id: "data/products.ts#filterAndSortProducts", label: "filterAndSortProducts" },
] as const;
