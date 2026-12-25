import * as React from "react";
import { useHotkeys } from "teecode-hooks";
import { ThemeToggle } from "teecode-ui";
import { ArrowRightIcon, FolderIcon } from "teecode-ui/icons";
import { MapMark } from "@/components/MapMark";
import { AUTHOR, navigate, ROUTES } from "@/lib/routes";
import { cn } from "@/utils/cn";
import { AppLink } from "./AppLink";
import { Hero } from "./Hero";
import { FRAMEWORKS, STEPS } from "./landing.constants";
import { primaryButton } from "./landing.styles";
import "./hero.css";

const LiveMap = React.lazy(() => import("./LiveMap"));
const PageList = React.lazy(() => import("./PageList"));
const ImportDialog = React.lazy(() =>
  import("@/modules/graph").then((module) => ({ default: module.ImportDialog })),
);

const container = "mx-auto w-full max-w-[960px] px-[clamp(1rem,4vw,1.5rem)]";
const heading =
  "text-[clamp(1.75rem,5vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.035em] text-balance";
const lead = "mt-3 max-w-xl text-[16px] leading-relaxed text-[var(--map-muted)] text-pretty";

export function LandingPage() {
  const [importing, setImporting] = React.useState(false);
  const [hasOpened, setHasOpened] = React.useState(false);

  const openDialog = () => {
    setHasOpened(true);
    setImporting(true);
  };

  useHotkeys({ "mod+o": openDialog });

  const openButton = (
    <button type="button" onClick={openDialog} className={primaryButton}>
      <FolderIcon className="size-4" /> Open your project
    </button>
  );

  return (
    <>
      <header className={cn(container, "flex h-16 items-center justify-between")}>
        <AppLink href={ROUTES.HOME} className="flex items-center gap-2.5 text-[15px] font-semibold">
          <MapMark /> Code Map
        </AppLink>
        <div className="flex items-center gap-1">
          <AppLink
            href={ROUTES.OVERVIEW}
            className="rounded-lg px-3 py-2 text-[14px] text-[var(--map-muted)] transition-colors hover:text-[var(--map-ink)]"
          >
            Sample
          </AppLink>
          <ThemeToggle size="sm" />
        </div>
      </header>

      <main>
        <Hero onOpen={openDialog} />
        <div className={container}>
          <section aria-label="A live map" className="mt-14">
            <React.Suspense
              fallback={<div className="h-[600px] rounded-2xl border border-[var(--map-line)]" />}
            >
              <LiveMap />
            </React.Suspense>
          </section>

          <section className="mt-28 grid gap-10 md:grid-cols-[1fr_1.15fr] md:items-start">
            <div>
              <h2 className={heading}>Read an app one page at a time</h2>
              <p className={lead}>
                Story mode turns a frontend into chapters: how it starts, then each page with what it draws,
                the data it asks for and where it leads.
              </p>
              <AppLink
                href={ROUTES.STORY("avion")}
                className="group mt-5 inline-flex items-center gap-1.5 text-[15px] font-medium"
              >
                Start the story
                <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
              </AppLink>
            </div>
            <React.Suspense
              fallback={<div className="h-[420px] rounded-2xl border border-[var(--map-line)]" />}
            >
              <PageList />
            </React.Suspense>
          </section>

          <section className="mt-28">
            <h2 className={heading}>Three steps, no setup</h2>
            <ol className="mt-8 grid overflow-hidden rounded-2xl border border-[var(--map-line)] md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="border-[var(--map-line)] p-6 not-last:border-b md:not-last:border-r md:not-last:border-b-0"
                >
                  <span className="font-mono text-[13px] text-[var(--map-subtle)]">{index + 1}</span>
                  <h3 className="mt-6 text-[17px] font-semibold tracking-tight">{step.title}</h3>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-[var(--map-muted)]">{step.text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="mt-28">
            <h2 className={heading}>It knows your framework</h2>
            <p className={lead}>
              Code Map finds the pages by itself in the setups below. Monorepos work too, with a map of how
              the packages depend on each other. Any other TypeScript or JavaScript folder still gets its map.
            </p>
            <ul className="mt-7 flex flex-wrap gap-2">
              {FRAMEWORKS.map((name) => (
                <li
                  key={name}
                  className="rounded-full border border-[var(--map-line)] px-4 py-2 text-[14.5px]"
                >
                  {name}
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-28 rounded-2xl border border-[var(--map-line)] bg-[var(--map-card)] px-6 py-14 text-center">
            <h2 className={heading}>Map the project you’re working on</h2>
            <p className="mx-auto mt-3 mb-7 max-w-md text-[16px] leading-relaxed text-[var(--map-muted)] text-balance">
              Pick its folder and look around. Close the tab and it’s forgotten.
            </p>
            {openButton}
          </section>
        </div>
      </main>

      <footer className={cn(container, "mt-20")}>
        <div className="flex flex-wrap justify-between gap-3 border-t border-[var(--map-line)] py-8 text-[13.5px] text-[var(--map-muted)]">
          <p>
            Built by{" "}
            <a
              href={AUTHOR.PORTFOLIO}
              className="text-[var(--map-ink)] underline underline-offset-4 hover:no-underline"
            >
              {AUTHOR.NAME}
            </a>
          </p>
          <a
            href="https://teecode-ui-docs.temitopedavid.xyz/"
            className="underline-offset-4 hover:text-[var(--map-ink)] hover:underline"
          >
            Built with Teecode UI
          </a>
        </div>
      </footer>

      {hasOpened ? (
        <React.Suspense fallback={null}>
          <ImportDialog
            open={importing}
            onOpenChange={setImporting}
            onImported={(project) => navigate(ROUTES.OVERVIEW, false, project.id)}
          />
        </React.Suspense>
      ) : null}
    </>
  );
}
