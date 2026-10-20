import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const out = execFileSync("node_modules/.bin/supabase", ["status", "-o", "env", "--workdir", "../.."], {
  encoding: "utf8",
});
const env = Object.fromEntries(
  out.split("\n").flatMap((line) => {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    return m ? [[m[1], m[2]]] : [];
  }),
);
if (!env.API_URL || !env.PUBLISHABLE_KEY) {
  throw new Error("The local Supabase stack is not running. Run `npm run db:start` first.");
}
writeFileSync(
  ".env.local",
  `NEXT_PUBLIC_SUPABASE_URL=${env.API_URL}\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${env.PUBLISHABLE_KEY}\n`,
);
console.log(`Wrote .env.local for ${env.API_URL}. Sign-in emails arrive at ${env.MAILPIT_URL}.`);
