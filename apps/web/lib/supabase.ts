import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { devClient } from "@/tests/dev-backend";

function realClient(): SupabaseClient {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see README.md).");
  }
  // ACCT-005: the implicit flow, so a sign-in link works in whichever browser opens it. The link itself is
  // followed by startSession: on its own the client would drop a guest's session for the link's (ACCT-038).
  return createClient(url, key, {
    auth: { flowType: "implicit", persistSession: true, detectSessionInUrl: false },
  });
}

// VITE_FAKE_BACKEND=true runs the app against an in-browser stand-in (development only).
export const supabase: SupabaseClient = import.meta.env.VITE_FAKE_BACKEND === "true" ? devClient() : realClient();
