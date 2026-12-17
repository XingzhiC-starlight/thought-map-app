import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { NodeId } from "@/lib/model";
import type { CanvasSession } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { useCanvasView } from "@/lib/store";
import { NightSwitch } from "../NightSwitch";
import { useCtl, type Controller } from "./controller";
import { Presence, nameOf, people, type Peer } from "./presence";
import { useShell } from "./shell";

// COLLAB-030 to COLLAB-043, CCOL-001 to CCOL-012: the presence strip and the marks on the map.

export const PresenceContext = createContext<Presence | null>(null);
const NONE: readonly Peer[] = [];
const noop = () => () => {};

export function usePeers(): readonly Peer[] {
  const p = useContext(PresenceContext);
  return useSyncExternalStore(p ? p.subscribe : noop, p ? p.peers : () => NONE);
}

/** Joins the canvas's presence channel once the signed-in user is known. */
export function usePresence(session: CanvasSession, ctl: Controller): Presence | null {
  const [presence, setPresence] = useState<Presence | null>(null);
  useEffect(() => {
    let stop: (() => void) | null = null;
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled || !data.session) return;
      let user = data.session.user.id;
      let name = nameOf(data.session.user);
      // Development only: `?as=<name>` gives a tab its own identity, to see presence with one fake account.
      const as = import.meta.env.VITE_FAKE_BACKEND === "true" ? new URLSearchParams(location.search).get("as") : null;
      if (as) {
        user = `dev:${as}`;
        name = as;
      }
      const p = new Presence(supabase, session.id, { user, name, role: session.role() }, ctl.shell);
      stop = p.start();
      ctl.presence = p;
      setPresence(p);
    });
    return () => {
      cancelled = true;
      stop?.();
      ctl.presence = null;
      setPresence(null);
    };
  }, [session, ctl]);
  return presence;
}

/** COLLAB-030 to COLLAB-032, CCOL-001 to CCOL-004. */
export function PresenceStrip() {
  const ctl = useCtl();
  const peers = usePeers();
  const doc = useShell((s) => s.doc);
  const layout = useShell((s) => s.layout);
  const view = useCanvasView((v) => v);
  const mapShown = !(doc && layout === "doc");
  const list = people(peers);
  const shown = list.slice(0, 4);
  const hidden = list.slice(4);
  const right = !doc ? 14 : layout === "doc" ? 164 : 126;
  const pointerOf = (p: Peer) => peers.find((t) => t.user === p.user && t.pointer)?.pointer ?? null;
  return (
    <div className="presence-strip" style={{ right }}>
      {shown.map((p, i) => {
        const ptr = pointerOf(p);
        const docName = p.doc ? view.docs.get(p.doc)?.name : undefined;
        const tip = `${p.name} — ${p.role === "viewer" ? "viewing" : "editing"}${docName !== undefined ? ` · in "${docName.trim() || "Untitled document"}"` : ""}${ptr ? " · click to go there" : ""}`;
        const can = !!ptr && mapShown;
        return (
          <div
            key={p.user}
            className="initials-square"
            title={tip}
            style={{ background: p.ink, zIndex: 10 - i, cursor: can ? "pointer" : "default" }}
            onClick={() => {
              if (!can || !ptr) return;
              const s = ctl.shell.get();
              ctl.shell.set({ pan: { x: s.viewport.w / 2 - ptr.x * s.zoom, y: s.viewport.h / 2 - ptr.y * s.zoom } });
            }}
          >
            {p.initials}
          </div>
        );
      })}
      {hidden.length > 0 && (
        <div className="initials-square more" title={hidden.map((p) => p.name).join(", ")}>
          +{hidden.length}
        </div>
      )}
      <NightSwitch className="night-switch" />
      <button className="share-button" title="Share" onPointerDown={(e) => e.stopPropagation()} onClick={() => ctl.toast("Sharing arrives with sign-in")}>
        Share
      </button>
    </div>
  );
}

/** COLLAB-041 to COLLAB-043, CCOL-010 to CCOL-012: drawn in the world layer, screen-fixed. */
export function RemoteMarks({ zoom }: { zoom: number }) {
  const peers = usePeers();
  const view = useCanvasView((v) => v);
  if (peers.length === 0) return null;
  const k = 1 / zoom;
  // COLLAB-042: when several people select one node, the most recent selection's ink shows.
  const outline = new Map<NodeId, { ink: string; at: number }>();
  for (const p of peers)
    for (const id of p.nodes) {
      const prev = outline.get(id);
      if (!prev || p.selAt > prev.at) outline.set(id, { ink: p.ink, at: p.selAt });
    }
  return (
    <>
      {[...outline].map(([id, o]) => {
        const n = view.nodes.get(id);
        if (!n) return null;
        return <div key={`sel-${id}`} className="remote-outline" style={{ left: n.x, top: n.y, width: n.w, height: n.h, outline: `${2 * k}px solid ${o.ink}`, outlineOffset: 3 * k }} />;
      })}
      {peers.map((p) => {
        if (!p.editing) return null;
        const n = view.nodes.get(p.editing);
        if (!n) return null;
        return (
          <div key={`edit-${p.tab}`} className="remote-tag editing" style={{ left: n.x, top: n.y, transform: `scale(${k}) translateY(calc(-100% - 6px))`, background: p.ink }}>
            {p.name}
          </div>
        );
      })}
      {peers.map((p) =>
        p.pointer ? (
          <div key={`ptr-${p.tab}`} className="remote-pointer" style={{ transform: `translate(${p.pointer.x}px, ${p.pointer.y}px) scale(${k})` }}>
            <svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true">
              <path d="M1 1 L1 15 L5 11.5 L8 17 L10.5 16 L7.6 10.4 L13 10.4 Z" fill={p.ink} stroke="var(--surface)" strokeWidth="1.2" />
            </svg>
            <span className="remote-tag" style={{ background: p.ink }}>
              {p.name}
            </span>
          </div>
        ) : null,
      )}
    </>
  );
}
