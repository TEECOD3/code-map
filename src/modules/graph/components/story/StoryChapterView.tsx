import { ArrowRightIcon, FileIcon, GlobeIcon } from "teecode-ui/icons";
import { LayersIcon } from "@/components/icons";
import type { StoryChapter } from "../../graph.types";
import {
  Empty,
  Lead,
  NavList,
  OutlineTree,
  QueryCard,
  RefChip,
  Section,
  Stat,
  TreeList,
  useStoryActions,
} from "./StoryParts";

function ChapterHeader({ chapter }: { chapter: StoryChapter }) {
  return (
    <header>
      <p className="font-mono text-[12px] text-[var(--map-subtle)]">
        {chapter.type === "prologue" ? "Prologue" : `Chapter ${chapter.number}`}
      </p>
      <h2 className="mt-1 text-[28px] leading-tight font-semibold tracking-tight">{chapter.title}</h2>
      <p className="mt-1 font-mono text-[13px] text-[var(--map-muted)]">{chapter.subtitle}</p>
    </header>
  );
}

function PrologueChapter({ chapter }: { chapter: Extract<StoryChapter, { type: "prologue" }> }) {
  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="Pages" value={chapter.counts.pages} />
        <Stat label="Components" value={chapter.counts.components} />
        <Stat label="Reads" value={chapter.counts.reads} />
        <Stat label="Writes" value={chapter.counts.writes} />
        <Stat label="Endpoints" value={chapter.counts.endpoints} />
      </div>
      <Lead lines={chapter.lead} />
      {chapter.packages.length ? (
        <Section title="Shared packages it uses">
          <div className="flex flex-wrap gap-1.5">
            {chapter.packages.map((name) => (
              <span
                key={name}
                className="rounded-md border border-[var(--map-line)] bg-[var(--map-card-head)] px-2 py-0.5 font-mono text-[12px]"
              >
                {name}
              </span>
            ))}
          </div>
        </Section>
      ) : null}
    </>
  );
}

function EntryChapter({ chapter }: { chapter: Extract<StoryChapter, { type: "entry" }> }) {
  const steps = [
    chapter.via.startsWith("index.html")
      ? {
          key: "html",
          title: "index.html",
          body: (
            <p className="text-[13px] text-[var(--map-muted)]">
              The page the browser asks for. Its module script starts the app.
            </p>
          ),
        }
      : null,
    chapter.entry
      ? {
          key: "entry",
          title: "Entry file",
          body: (
            <div className="flex flex-col gap-3">
              <RefChip target={chapter.entry} className="self-start" />
              {chapter.outline.length ? (
                <OutlineTree nodes={chapter.outline} />
              ) : (
                <p className="text-[13px] text-[var(--map-muted)]">It doesn't render JSX itself.</p>
              )}
            </div>
          ),
        }
      : null,
    chapter.shell && chapter.shell.symbolId !== chapter.entry?.symbolId
      ? {
          key: "shell",
          title: "The shell every page sits in",
          body: (
            <div className="flex flex-col gap-3">
              <RefChip target={chapter.shell} className="self-start" />
              {chapter.shellOutline.length ? <OutlineTree nodes={chapter.shellOutline} /> : null}
            </div>
          ),
        }
      : null,
  ].filter((step): step is NonNullable<typeof step> => step !== null);

  return (
    <>
      <Lead lines={chapter.lead} />
      <Section title="Boot sequence" hint="Read top to bottom: each step hands the screen to the next.">
        <ol className="flex flex-col">
          {steps.map((step, position) => (
            <li key={step.key} className="relative flex gap-4 pb-6 last:pb-0">
              <span className="relative z-10 grid size-7 shrink-0 place-items-center rounded-full border border-[var(--map-line)] bg-[var(--map-card)] font-mono text-[12px] font-semibold">
                {position + 1}
              </span>
              {position < steps.length - 1 ? (
                <span className="absolute top-7 bottom-0 left-[13px] w-px bg-[var(--map-line)]" aria-hidden />
              ) : null}
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="mb-2 text-[14px] font-semibold">{step.title}</p>
                {step.body}
              </div>
            </li>
          ))}
        </ol>
      </Section>
      <Section
        title="Always one click away"
        hint="Links in the shell, so they are on every page."
        count={chapter.shellLinks.length}
      >
        {chapter.shellLinks.length ? (
          <NavList navs={chapter.shellLinks} direction="out" />
        ) : (
          <Empty>The shell doesn't link to any page.</Empty>
        )}
      </Section>
    </>
  );
}

function RoutesChapter({ chapter }: { chapter: Extract<StoryChapter, { type: "routes" }> }) {
  const { openChapter, chapterTitle } = useStoryActions();
  return (
    <>
      <Lead lines={chapter.lead} />
      <Section title="Every URL" count={chapter.routes.length}>
        <div className="overflow-hidden rounded-xl border border-[var(--map-line)]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-[var(--map-card-head)] text-[12px] text-[var(--map-muted)]">
              <tr>
                <th className="px-3 py-2 font-medium">URL</th>
                <th className="px-3 py-2 font-medium">Drawn by</th>
                <th className="hidden px-3 py-2 font-medium md:table-cell">File</th>
              </tr>
            </thead>
            <tbody>
              {chapter.routes.map((route) => (
                <tr
                  key={`${route.role}:${route.path}:${route.file}`}
                  className="border-t border-[var(--map-row-line)]"
                >
                  <td className="px-3 py-2">
                    {route.chapterId ? (
                      <button
                        type="button"
                        onClick={() => openChapter(route.chapterId!)}
                        className="font-mono font-semibold hover:underline"
                      >
                        {route.path}
                      </button>
                    ) : (
                      <span className="font-mono text-[var(--map-muted)]">
                        {route.path}{" "}
                        <span className="ml-1 rounded bg-[var(--map-card-head)] px-1 text-[10.5px] uppercase">
                          layout
                        </span>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {route.page ? (
                      <RefChip target={route.page} showLayer={false} />
                    ) : (
                      <span className="text-[var(--map-subtle)]">no screen</span>
                    )}
                  </td>
                  <td className="hidden px-3 py-2 font-mono text-[12px] text-[var(--map-muted)] md:table-cell">
                    {route.file.split("/").slice(-3).join("/")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section
        title="How pages lead to each other"
        hint="Links and redirects inside pages, not counting the shell."
        count={chapter.links.length}
      >
        {chapter.links.length ? (
          <ul className="flex flex-col gap-1.5">
            {chapter.links.map((link) => (
              <li key={`${link.from}:${link.to}`} className="flex flex-wrap items-center gap-2 text-[13px]">
                <button
                  type="button"
                  onClick={() => openChapter(link.from)}
                  className="rounded-md border border-[var(--map-line)] bg-[var(--map-card)] px-2 py-0.5 font-mono hover:border-[var(--map-edge)]"
                >
                  {chapterTitle(link.from)}
                </button>
                <ArrowRightIcon className="size-3.5 text-[var(--map-subtle)]" aria-hidden />
                <button
                  type="button"
                  onClick={() => openChapter(link.to)}
                  className="rounded-md border border-[var(--map-line)] bg-[var(--map-card)] px-2 py-0.5 font-mono hover:border-[var(--map-edge)]"
                >
                  {chapterTitle(link.to)}
                </button>
                <span className="text-[12px] text-[var(--map-subtle)]">{link.via}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No page links straight to another.</Empty>
        )}
      </Section>
    </>
  );
}

function PageChapter({ chapter }: { chapter: Extract<StoryChapter, { type: "page" }> }) {
  return (
    <>
      <div className="mt-5 flex flex-wrap items-center gap-2 text-[13px] text-[var(--map-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <FileIcon className="size-3.5" aria-hidden /> declared in
        </span>
        {chapter.routeFile ? <RefChip target={chapter.routeFile} showLayer={false} /> : null}
        {chapter.page && chapter.page.file !== chapter.routeFile?.file ? (
          <>
            <span>drawn by</span>
            <RefChip target={chapter.page} />
          </>
        ) : null}
      </div>
      <Lead lines={chapter.lead} />

      {chapter.redirects.length ? (
        <Section title="Sends people on" count={chapter.redirects.length}>
          <NavList navs={chapter.redirects} direction="out" />
        </Section>
      ) : null}

      <Section
        title="What it draws"
        hint="The components this page renders, nested the way they appear. Shared ones come from packages."
        count={chapter.tree.length}
      >
        {chapter.tree.length ? (
          <TreeList nodes={chapter.tree} />
        ) : (
          <Empty>This page doesn't render other components.</Empty>
        )}
      </Section>

      <Section
        title="What it reads"
        hint="Each card follows one query from the hook the page calls down to where the data comes from."
        count={chapter.queries.length}
      >
        {chapter.queries.length ? (
          <div className="flex flex-col gap-2.5">
            {chapter.queries.map((query) => (
              <QueryCard key={query.id} query={query} />
            ))}
          </div>
        ) : (
          <Empty>No reads through a query hook on this page.</Empty>
        )}
      </Section>

      {chapter.mutations.length ? (
        <Section title="What it can change" count={chapter.mutations.length}>
          <div className="flex flex-col gap-2.5">
            {chapter.mutations.map((query) => (
              <QueryCard key={query.id} query={query} />
            ))}
          </div>
        </Section>
      ) : null}

      {chapter.hooks.length ? (
        <Section title="Hooks it calls" count={chapter.hooks.length}>
          <div className="flex flex-wrap gap-1.5">
            {chapter.hooks.map((ref) => (
              <RefChip key={ref.symbolId} target={ref} showLayer={ref.shared} />
            ))}
          </div>
        </Section>
      ) : null}

      <Section title="Where it leads" count={chapter.leadsTo.length}>
        {chapter.leadsTo.length ? (
          <NavList navs={chapter.leadsTo} direction="out" />
        ) : (
          <Empty>Nothing on this page links to another page. People leave through the shell.</Empty>
        )}
      </Section>

      <Section title="How people get here" count={chapter.arrivesFrom.length}>
        {chapter.arrivesFrom.length ? (
          <NavList navs={chapter.arrivesFrom} direction="in" />
        ) : (
          <Empty>Nothing links here. People reach it by typing the URL.</Empty>
        )}
      </Section>

      <Section
        title="Files to read, in order"
        hint="Nearest first: the route, then what it renders, then the data layer."
        count={chapter.files.length}
      >
        <ol className="flex flex-col gap-1">
          {chapter.files.map((ref, position) => (
            <li key={ref.file} className="flex items-center gap-3">
              <span className="w-6 text-right font-mono text-[11px] text-[var(--map-subtle)]">
                {position + 1}
              </span>
              <RefChip target={ref} />
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}

function DataChapter({ chapter }: { chapter: Extract<StoryChapter, { type: "data" }> }) {
  const { openChapter, chapterTitle } = useStoryActions();
  return (
    <>
      <Lead lines={chapter.lead} />
      <Section title="Endpoints" count={chapter.endpoints.length}>
        {chapter.endpoints.length ? (
          <ul className="flex flex-col gap-2">
            {chapter.endpoints.map(({ endpoint, chapters }) => (
              <li
                key={`${endpoint.method} ${endpoint.url}`}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--map-line)] bg-[var(--map-card)] p-3 text-[13px]"
              >
                <GlobeIcon className="size-4 text-[var(--map-muted)]" aria-hidden />
                <span className="font-mono font-semibold">{endpoint.method}</span>
                <span className="font-mono break-all">{endpoint.url}</span>
                <RefChip target={endpoint.ref} />
                <span className="ml-auto flex flex-wrap gap-1">
                  {chapters.map((chapterId) => (
                    <button
                      key={chapterId}
                      type="button"
                      onClick={() => openChapter(chapterId)}
                      className="rounded-md px-1.5 py-0.5 font-mono text-[12px] hover:bg-[var(--map-card-head)]"
                    >
                      {chapterTitle(chapterId)}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>
            No HTTP call was found. The data lives in the browser, in a mock, or behind a library the scanner
            doesn't follow.
          </Empty>
        )}
      </Section>
      <Section title="Every query hook" count={chapter.queries.length}>
        {chapter.queries.length ? (
          <div className="flex flex-col gap-2.5">
            {chapter.queries.map(({ query, chapters }) => (
              <QueryCard key={query.id} query={query} usedOn={chapters} />
            ))}
          </div>
        ) : (
          <Empty>This app has no query hooks.</Empty>
        )}
      </Section>
    </>
  );
}

export function StoryChapterView({ chapter }: { chapter: StoryChapter }) {
  return (
    <div>
      <ChapterHeader chapter={chapter} />
      {chapter.type === "prologue" ? <PrologueChapter chapter={chapter} /> : null}
      {chapter.type === "entry" ? <EntryChapter chapter={chapter} /> : null}
      {chapter.type === "routes" ? <RoutesChapter chapter={chapter} /> : null}
      {chapter.type === "page" ? <PageChapter chapter={chapter} /> : null}
      {chapter.type === "data" ? <DataChapter chapter={chapter} /> : null}
      {chapter.type === "prologue" ? (
        <p className="mt-8 flex items-center gap-2 text-[12.5px] text-[var(--map-muted)]">
          <LayersIcon className="size-4" aria-hidden /> Click any name to read its code on the right.
        </p>
      ) : null}
    </div>
  );
}
