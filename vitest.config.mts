import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": r("./src"),
      // `server-only` melempar error di luar React Server; di test cukup modul kosong.
      "server-only": r("./src/test/empty.ts"),
    },
  },
  test: { include: ["src/**/*.test.ts"] },
});
