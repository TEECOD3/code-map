import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { localProject } from "./local/local-project.ts";

const localRoot = process.env.CODE_MAP_ROOT;

export default defineConfig(({ command }) => {
  const isLocal = command === "serve" && Boolean(localRoot);
  return {
    define: { __LOCAL_PROJECT__: JSON.stringify(isLocal) },
    resolve: { tsconfigPaths: true, dedupe: ["react", "react-dom"] },
    plugins: [tailwindcss(), react(), ...(isLocal ? [localProject(localRoot!)] : [])],
    server: { port: 8410 },
  };
});
