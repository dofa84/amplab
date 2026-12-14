import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    fileParallelism: false,
    env: { DATABASE_URL: process.env.DATABASE_URL ?? "postgres://postgres@localhost:54329/amplab_test",
           CREDENTIALS_ENC_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" },
  },
});
