import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

// Orion Worship is a desktop app: Electron loads the plain static build from
// `dist/` (see electron/main.cjs). `vite` (dev) is only used while developing.
export default defineConfig({
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    tsconfigPaths(),
  ],
  server: { port: 8080, strictPort: true },
  build: { outDir: "dist", emptyOutDir: true },
});
