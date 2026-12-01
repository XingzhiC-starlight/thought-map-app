import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(
    "Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see README.md).",
  );
}

// ACCT-005: the implicit flow, so a sign-in link works in whichever browser opens it.
export const supabase = createClient(url, key, {
  auth: { flowType: "implicit", persistSession: true, detectSessionInUrl: true },
});
