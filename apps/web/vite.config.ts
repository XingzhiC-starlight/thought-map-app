import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
  server: { port: 3000, strictPort: true },
  test: {
    projects: [
      {
        extends: true,
        test: { name: "unit", environment: "jsdom", include: ["components/**/*.test.tsx"] },
      },
      {
        extends: true,
        test: { name: "db", environment: "node", include: ["tests/db/**/*.test.ts"], testTimeout: 20000 },
      },
      {
        extends: true,
        test: { name: "store", environment: "node", include: ["lib/**/*.test.ts"], setupFiles: ["tests/store-setup.ts"] },
      },
    ],
  },
});
