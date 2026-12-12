import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Vitest configuration.
//
// Separate from vite.config.ts so the PWA + TanStack Start plugins don't
// interfere with the test runner. Mirrors the `@/ -> src/` alias from
// tsconfig.json so imports resolve the same way in tests as in the app.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
  },
});
