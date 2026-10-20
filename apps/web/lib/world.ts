import type { SupabaseClient } from "@supabase/supabase-js";

export type Role = "owner" | "editor" | "viewer";

export type CanvasEntry = {
  id: string;
  name: string;
  role: Role;
  folderId: string | null;
  ord: number;
};

export type Folder = { id: string; name: string; ord: number };

// OM-032. A missing record yields factory preferences (ACCT-023); the fields
// that only the canvas reads arrive with the canvas.
export type Preferences = {
  atHome: boolean;
  curCanvasId: string | null;
  homeView: "grid" | "list";
  homeLoc: string | null;
};

export type World = {
  canvases: CanvasEntry[];
  folders: Folder[];
  preferences: Preferences;
};

const FACTORY_PREFERENCES: Preferences = {
  atHome: true,
  curCanvasId: null,
  homeView: "grid",
  homeLoc: null,
};

// ACCT-020: the workspace layer in one round of requests. Row-level security
// limits each query to what the signed-in user may read.
export async function loadWorld(client: SupabaseClient, userId: string): Promise<World> {
  const [members, folders, preferences] = await Promise.all([
    client.from("members").select("role, folder_id, ord, canvases (id, name)").eq("user_id", userId),
    client.from("folders").select("id, name, ord"),
    client.from("preferences").select("data").maybeSingle(),
  ]);
  const error = members.error ?? folders.error ?? preferences.error;
  if (error) throw error;

  const canvases = (members.data ?? []).flatMap((m) => {
    const canvas = Array.isArray(m.canvases) ? m.canvases[0] : m.canvases;
    if (!canvas) return [];
    return [{ id: canvas.id, name: canvas.name, role: m.role as Role, folderId: m.folder_id, ord: m.ord }];
  });

  const stored = preferences.data?.data;
  if (stored !== undefined && (typeof stored !== "object" || stored === null || Array.isArray(stored))) {
    throw new Error("preferences record is not an object");
  }

  return {
    canvases,
    folders: folders.data ?? [],
    preferences: { ...FACTORY_PREFERENCES, ...stored },
  };
}
