import * as React from "react";
import { LandingPage } from "@/features/landing/LandingPage";
import { isMapPath, navigate, ROUTES, useMapLocation } from "@/lib/routes";

const CodeMapScreen = React.lazy(() =>
  import("@/modules/graph").then((module) => ({ default: module.CodeMapScreen })),
);

const TITLE = {
  HOME: "Code Map: see how your code fits together",
  MAP: "Map · Code Map",
} as const;

export function App() {
  const { path } = useMapLocation();
  const onMap = __LOCAL_PROJECT__ || isMapPath(path);

  React.useEffect(() => {
    if (__LOCAL_PROJECT__ && !isMapPath(path)) navigate(ROUTES.OVERVIEW, true);
    document.title = onMap ? TITLE.MAP : TITLE.HOME;
    if (!onMap) window.scrollTo(0, 0);
  }, [onMap, path]);

  if (!onMap) return <LandingPage />;
  return (
    <React.Suspense
      fallback={
        <div className="grid h-dvh place-items-center text-[13px] text-[var(--map-muted)]">
          Loading the map…
        </div>
      }
    >
      <CodeMapScreen />
    </React.Suspense>
  );
}
