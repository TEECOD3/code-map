import { ArrowRightIcon } from "teecode-ui/icons";
import { ROUTES } from "@/lib/routes";
import { SAMPLE, SAMPLE_PROJECT, useCodeGraph, useStory, type StoryChapter } from "@/modules/graph";
import { AppLink } from "./AppLink";

type PageChapter = Extract<StoryChapter, { type: "page" }>;

const isPage = (chapter: StoryChapter): chapter is PageChapter => chapter.type === "page";

const PAGES_SHOWN = 7;
const PARTS_SHOWN = 3;

const describe = (page: PageChapter): string => {
  const names = page.tree.map((node) => node.ref.name).slice(0, PARTS_SHOWN);
  return names.length ? `Draws ${names.join(", ")}` : "Draws plain HTML";
};

export default function PageList() {
  const { data: graph } = useCodeGraph(SAMPLE_PROJECT);
  const story = useStory(graph, SAMPLE.NAME);
  const pages = story?.chapters.filter(isPage).slice(0, PAGES_SHOWN) ?? [];

  return (
    <ol className="min-h-[420px] overflow-hidden rounded-2xl border border-[var(--map-line)] bg-[var(--map-card)]">
      {pages.map((page) => (
        <li key={page.id} className="border-b border-[var(--map-line)] last:border-b-0">
          <AppLink
            href={ROUTES.STORY(SAMPLE.NAME, page.id)}
            className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-[var(--map-card-head)]"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-mono text-[13.5px]">{page.route}</span>
              <span className="block truncate text-[13px] text-[var(--map-muted)]">{describe(page)}</span>
            </span>
            <ArrowRightIcon className="size-4 shrink-0 text-[var(--map-subtle)] transition-transform group-hover:translate-x-0.5" />
          </AppLink>
        </li>
      ))}
    </ol>
  );
}
