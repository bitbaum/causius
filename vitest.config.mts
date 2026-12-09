import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    environment: "node",
    // Resolve next-intl's Next imports through Vite, as the app bundler does.
    // Native Node ESM cannot resolve its extensionless next/navigation import.
    server: { deps: { inline: ["next-intl"] } },
    include: ["components/**/*.test.ts", "lib/**/*.test.ts", "app/**/*.test.ts", "i18n/**/*.test.ts", "eval/**/*.test.ts"],
    testTimeout: 30000,
    // A fresh PGlite per file boots in a few seconds, but a cold machine
    // starting every file at once took past the 10 s default and failed
    // whole files without running a test.
    hookTimeout: 60000,
    maxWorkers: 3,
  },
});
