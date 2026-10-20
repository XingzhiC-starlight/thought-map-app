import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(
    "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see README.md).",
  );
}

// ACCT-005: the implicit flow, so a sign-in link works in whichever browser opens it.
export const supabase = createClient(url, key, {
  auth: { flowType: "implicit", persistSession: true, detectSessionInUrl: true },
});
