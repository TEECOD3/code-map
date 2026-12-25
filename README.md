# Code Map

See how a TypeScript or JavaScript project fits together. Open a folder and Code Map draws its pages, components, hooks and functions, with a line for each place one uses another.

It runs in the browser and nothing is uploaded. Built with React, Vite, [Teecode UI](https://www.npmjs.com/package/teecode-ui) and [Teecode Hooks](https://www.npmjs.com/package/teecode-hooks).

## Run it

Needs Node 22.18 or newer and pnpm.

```bash
pnpm install
pnpm dev
```

Open http://localhost:8410. The landing page is at `/` and the map is at `/map`.

## Map a project on your computer

There are two ways:

- **In the browser.** Click "Open your project" and pick a folder. In Chrome and Edge you can also save edits back to it. Other browsers open it read-only.
- **From the terminal.** `pnpm local ../my-app` starts Code Map on that folder in any browser, with saving and "Open in editor" links for VS Code.

## How it works

- `scanner/` reads the source with the TypeScript compiler and lists every symbol and link. It runs in Node, and in a web worker for folders opened in the browser.
- `src/modules/graph/` turns that list into the map, the search, the story and the editor.
- `src/features/landing/` is the landing page.
- `local/` serves a folder from disk for `pnpm local`. It only serves scanned files, and only accepts saves from Code Map itself.

The scanner finds pages in Next.js, Remix, TanStack Router, React Router and Expo Router apps. It follows links by name and import, so code reached only through strings or dependency injection will not show a line.

## The sample

The map opens on [Avion](https://github.com/TEECOD3/Avion), an online shop, stored in `public/samples/avion.json`. To refresh it from a checkout:

```bash
pnpm sample ../Avion
```

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm format:check
pnpm build
```
