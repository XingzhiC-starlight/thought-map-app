import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const alias = { "@": path.resolve(__dirname) };

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [react()],
        resolve: { alias },
        test: { name: "unit", environment: "jsdom", include: ["components/**/*.test.tsx"] },
      },
      {
        resolve: { alias },
        test: { name: "db", environment: "node", include: ["tests/db/**/*.test.ts"], testTimeout: 20000 },
      },
    ],
  },
});
