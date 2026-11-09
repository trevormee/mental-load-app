import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // Pure unit tests. DB/RLS tests live in tests/db and run via `npm run test:db`.
    include: ["src/**/*.test.ts"],
    environment: "node",
    // Run tests with a non-Chicago system TZ to catch accidental reliance on local time.
    env: { TZ: "Asia/Tokyo" },
  },
});
