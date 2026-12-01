// While the product is being built, the app has no sign-in screen: a visitor without a session gets a
// Supabase anonymous user, so auth.uid(), RLS and save_items work unchanged. Set
// VITE_REQUIRE_SIGN_IN=true to bring back the sign-in screen (ACCT-001 onward); nothing else changes.
export const SIGN_IN_REQUIRED = import.meta.env.VITE_REQUIRE_SIGN_IN === "true";
