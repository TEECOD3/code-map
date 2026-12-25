import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { TeecodeProvider } from "teecode-ui";
import { App } from "./app";
import { readTheme, saveTheme } from "./lib/theme";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const root = document.getElementById("app");

if (root) {
  createRoot(root).render(
    <QueryClientProvider client={queryClient}>
      <TeecodeProvider defaultTheme={readTheme()} onThemeChange={saveTheme}>
        <App />
      </TeecodeProvider>
    </QueryClientProvider>,
  );
}
