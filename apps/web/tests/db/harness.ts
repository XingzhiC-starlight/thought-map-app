import { execFileSync } from "node:child_process";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Target = { url: string; publishableKey: string; secretKey: string };

const supabaseCli = (...args: string[]) =>
  execFileSync(path.resolve("node_modules/.bin/supabase"), args, { cwd: path.resolve("../.."), encoding: "utf8", stdio: "pipe" });

function localTarget(): Target {
  const out = supabaseCli("status", "-o", "env");
  const env = Object.fromEntries(
    out.split("\n").flatMap((line) => {
      const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
      return m ? [[m[1], m[2]]] : [];
    }),
  );
  return { url: env.API_URL, publishableKey: env.PUBLISHABLE_KEY, secretKey: env.SECRET_KEY };
}

// SUPABASE_URL and the two keys point the suite at a hosted project instead of the local stack.
export const target: Target = process.env.SUPABASE_URL
  ? {
      url: process.env.SUPABASE_URL,
      publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
      secretKey: process.env.SUPABASE_SECRET_KEY ?? "",
    }
  : localTarget();

/** One statement as the superuser, for what the API never reaches. Only the local stack has this way in. */
export const hasSql = !process.env.SUPABASE_URL;
export function sql<T>(statement: string): T[] {
  return JSON.parse(supabaseCli("db", "query", "--local", "--agent", "no", "-o", "json", statement)) as T[];
}

const admin = createClient(target.url, target.secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export type TestUser = { id: string; email: string; client: SupabaseClient };

const created: string[] = [];

export async function signedInUser(): Promise<TestUser> {
  const email = `test-${crypto.randomUUID()}@example.com`;
  const password = crypto.randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  created.push(data.user.id);
  const client = createClient(target.url, target.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, email, client };
}

/** A visitor without an account (ACCT-008). */
export async function guestUser(): Promise<TestUser> {
  const client = createClient(target.url, target.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw error;
  created.push(data.user!.id);
  return { id: data.user!.id, email: "", client };
}

/** ACCT-035, without the email: the guest's user gets an address and stops being anonymous. */
export async function becomeAccount(guest: TestUser): Promise<void> {
  const { data, error } = await admin.auth.admin.updateUserById(guest.id, { email: `test-${crypto.randomUUID()}@example.com`, email_confirm: true });
  if (error) throw error;
  if (data.user.is_anonymous) throw new Error("still a guest");
}

export async function userExists(id: string): Promise<boolean> {
  const { data, error } = await admin.auth.admin.getUserById(id);
  if (error && error.code !== "user_not_found") throw error;
  return !!data.user;
}

export async function newCanvas(owner: TestUser): Promise<string> {
  const { data, error } = await owner.client.from("canvases").insert({}).select("id").single();
  if (error) throw error;
  return data.id;
}

// Sharing has no functions yet (ACCT-053), so tests add members with the secret key.
export async function addMember(canvasId: string, user: TestUser, role: "editor" | "viewer") {
  const { error } = await admin.from("members").insert({ canvas_id: canvasId, user_id: user.id, role, ink: 1 });
  if (error) throw error;
}

export async function deleteUser(id: string) {
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) throw error;
  created.splice(created.indexOf(id), 1);
}

export async function deleteTestUsers() {
  for (const id of created.splice(0)) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error && error.code !== "user_not_found") throw error; // a guest is gone once an account has claimed it
  }
}
