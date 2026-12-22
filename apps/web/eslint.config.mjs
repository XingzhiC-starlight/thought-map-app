import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

// The store's internals are unreachable from feature code: only lib/store/**, lib/archive/** (which
// parses items for files and never saves one) and tests/** may import lib/items.ts, anything under
// lib/store/ other than its index, or the functions loadWorld and sendWorldChange of lib/world.ts
// (features keep its types). So a feature cannot save, read the world without replaying it, or
// write a record without the outbox.
const storeInternals = {
  files: ["**/*.{ts,tsx,mts}"],
  ignores: ["lib/store/**", "lib/archive/**", "tests/**", "lib/items.ts", "lib/items.test.ts", "lib/world.ts"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        paths: [
          { name: "@/lib/items", message: "The save_items wire shape belongs to the store. Act through @/lib/store." },
          {
            name: "@/lib/world",
            importNames: ["loadWorld", "sendWorldChange"],
            message: "Load the world through openWorld and write records through the world store (@/lib/store).",
          },
        ],
        patterns: [
          { group: ["@/lib/store/*", "@/lib/store/**/*", "**/lib/store/*", "!@/lib/store"], message: "Import the store's public surface from @/lib/store." },
          { group: ["**/lib/items", "./items", "../items"], message: "The save_items wire shape belongs to the store. Act through @/lib/store." },
        ],
      },
    ],
  },
};

export default defineConfig([
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  globalIgnores(["dist/**"]),
  storeInternals,
]);
