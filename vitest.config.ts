import { defineConfig } from "vitest/config"
import path from "node:path"

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    exclude: ["e2e/**", "node_modules/**", ".next/**"],
    setupFiles: ["./tests/unit-setup.ts"],
    globalSetup: process.env.VITEST_INTEGRATION
      ? ["./tests/global-setup.ts"]
      : undefined,
    coverage: {
      provider: "v8",
      include: [
        "src/lib/normalize.ts",
        "src/lib/timezone.ts",
        "src/lib/crypto.ts",
        "src/lib/ingest.ts",
        "src/lib/api-keys.ts",
      ],
      thresholds: {
        lines: 90,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})
