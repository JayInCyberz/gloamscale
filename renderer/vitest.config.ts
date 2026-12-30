import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";
import { makeIndexFilesPlugin } from "./src/assets/vite-plugin-make-indexes.ts";

export default defineConfig({
  plugins: [tsconfigPaths(), makeIndexFilesPlugin()],
  test: {
    includeSource: ["src/**/*.{js,ts}"],
    globals: true,
    setupFiles: ["./specs/vitest.setup.ts"],
    // the build machine is slower than a desk
    testTimeout: 30_000,
    coverage: {
      exclude: ["*.vue"],
    },
  },
  define: {
    "import.meta.vitest": "undefined",
  },
  resolve: {
    alias: {
      // the updater, tested here without Electron
      "original-fs": "node:fs",
      "@/assets/data/en": "./src/parser/en",
    },
  },
});
