import "./workspace.css";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { newCanvasId, newFolderId, type CanvasId, type FolderId } from "@/lib/model";
import { useStatusWord, useWorld, type WorldChange, type WorldStore } from "@/lib/store";
import type { CanvasEntry, Folder, World } from "@/lib/world";
import { FRESH_POSTURE } from "@/lib/world";
import { paint } from "@/lib/paint";
import type { Account } from "./account";
import { Compass } from "./Brand";
import { NightSwitch } from "./NightSwitch";
import { StatusWord } from "./StatusWord";
import type { CanvasBackups } from "./useBackups";

// WS-001 to WS-034, WSO-001 to WSO-024, CWS-001 to CWS-044: the Canvases page.

type Props = {
  world: WorldStore;
  account: Account;
  backups: CanvasBackups;
  enter: (id: CanvasId) => void;
  toast: (text: string) => void;
};
type Item = { kind: "canvas"; c: CanvasEntry } | { kind: "folder"; f: Folder };
type Dialog = { title: string; body: string; confirm: string; run: () => void } | null;

const idOf = (i: Item) => (i.kind === "canvas" ? i.c.id : i.f.id);
const ordOf = (i: Item) => (i.kind === "canvas" ? i.c.placement.ord : i.f.ord);
const nameOf = (i: Item) => (i.kind === "canvas" ? i.c.name.trim() || "Untitled canvas" : i.f.name.trim() || "Untitled folder");
const trunc = (t: string) => (t.trim().length > 52 ? `${t.trim().slice(0, 52).trim()}…` : t.trim());

/** WSO-016. */
function sequence(w: World, folder: FolderId | null): Item[] {
  const folders = new Set(w.folders.map((f) => f.id));
  const items: Item[] =
    folder === null
      ? [...w.canvases.filter((c) => c.placement.folderId === null || !folders.has(c.placement.folderId)).map((c): Item => ({ kind: "canvas", c })), ...w.folders.map((f): Item => ({ kind: "folder", f }))]
      : w.canvases.filter((c) => c.placement.folderId === folder).map((c): Item => ({ kind: "canvas", c }));
  return items.sort((a, b) => ordOf(a) - ordOf(b) || (idOf(a) < idOf(b) ? -1 : 1));
}
/** WSO-017. */
const firstSlot = (items: readonly Item[], except?: string) => {
  const ords = items.filter((i) => idOf(i) !== except).map(ordOf);
  return ords.length ? Math.min(...ords) - 10 : 0;
};
const metaOf = (i: Item, w: World) => {
  if (i.kind === "folder") {
    const n = w.canvases.filter((c) => c.placement.folderId === i.f.id).length;
    return n === 1 ? "1 canvas" : `${n} canvases`;
  }
  const q = i.c.questionCount;
  const base = q === 1 ? "1 question" : `${q} questions`;
  return i.c.role === "viewer" ? `${base} · View only` : i.c.shared ? `${base} · Shared` : base;
};

export function Workspace({ world, account, backups, enter, toast }: Props) {
  const w = useWorld((x) => x);
  const word = useStatusWord("workspace");
  const prefs = w.preferences;
  const loc = prefs.homeLoc && w.folders.some((f) => f.id === prefs.homeLoc) ? prefs.homeLoc : null; // WS-030, WS-032
  const items = sequence(w, loc);
  const folder = loc ? w.folders.find((f) => f.id === loc)! : null;
  const [menu, setMenu] = useState<string | null>(null);
  const [sub, setSub] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [drillKey, setDrillKey] = useState(0);
  const pendingOpen = useRef<ReturnType<typeof setTimeout> | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const act = (changes: WorldChange[]) => world.act(changes);
  const drag = useWorkspaceDrag(content, items, prefs.homeView, w, (changes, moved) => {
    act(changes);
    if (moved) toast(`Moved to "${moved.trim() || "Untitled folder"}"`);
  });

  const cancelOpen = () => {
    if (pendingOpen.current) clearTimeout(pendingOpen.current);
    pendingOpen.current = null;
  };
  const goRoot = () => {
    if (loc) {
      act([{ op: "preferences", patch: { homeLoc: null } }]);
      setDrillKey((k) => k + 1);
    }
  };

  // KEY-011: the page's Esc ladder.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (dialog) return setDialog(null);
      if (accountOpen) return setAccountOpen(false);
      if (menu) return setMenu(null);
      if (renaming) return;
      goRoot();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (!menu && !accountOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.(".menu, .tile-more, .account-button")) {
        setMenu(null);
        setAccountOpen(false);
        setSub(false);
      }
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [menu, accountOpen]);

  /** WS-014. */
  const create = () => {
    const id = newCanvasId();
    act([{ op: "createCanvas", canvas: id, placement: { folderId: loc, ord: firstSlot(items), lastOpened: Date.now(), view: FRESH_POSTURE } }]);
    enter(id);
  };
  /** WS-015. */
  const click = (i: Item) => {
    cancelOpen();
    pendingOpen.current = setTimeout(() => {
      pendingOpen.current = null;
      if (i.kind === "canvas") enter(i.c.id);
      else {
        act([{ op: "preferences", patch: { homeLoc: i.f.id } }]);
        setDrillKey((k) => k + 1);
      }
    }, 230);
  };
  const rename = (i: Item, name: string | null) => {
    setRenaming(null);
    if (name === null) return;
    const n = name.trim() || (i.kind === "canvas" ? "Untitled canvas" : "Untitled folder");
    if (i.kind === "canvas" && n !== i.c.name) act([{ op: "renameCanvas", canvas: i.c.id, name: n }]);
    if (i.kind === "folder" && n !== i.f.name) act([{ op: "folder", folder: { ...i.f, name: n } }]);
  };
  /** WS-025, WSO-020. */
  const moveTo = (c: CanvasEntry, target: FolderId | null) => {
    setMenu(null);
    setSub(false);
    if ((c.placement.folderId ?? null) === target) return;
    act([{ op: "placement", canvas: c.id, patch: { folderId: target, ord: firstSlot(sequence(w, target), c.id) } }]);
    toast(target ? `Moved to "${w.folders.find((f) => f.id === target)?.name.trim() || "Untitled folder"}"` : "Moved to Canvases");
  };
  /** WS-026, WSO-019. */
  const newFolder = (c: CanvasEntry) => {
    setMenu(null);
    setSub(false);
    const id = newFolderId();
    const root = sequence(w, null);
    act([
      { op: "folder", folder: { id, name: "Untitled folder", createdAt: Date.now(), ord: firstSlot(root, c.id) } },
      { op: "placement", canvas: c.id, patch: { folderId: id, ord: 0 } },
    ]);
    toast('Moved to "Untitled folder"');
    if (!loc) setRenaming(id);
  };
  /** DEL-040 to DEL-047. */
  const requestDelete = (i: Item) => {
    setMenu(null);
    if (i.kind === "folder") {
      const inside = sequence(w, i.f.id);
      const run = () => {
        // WSO-021: spliced into the root at the folder's slot, then rewritten by tens.
        const root = sequence(w, null);
        const at = root.findIndex((x) => idOf(x) === i.f.id);
        const next = [...root.slice(0, at), ...inside, ...root.slice(at + 1)];
        act([{ op: "deleteFolder", folder: i.f.id }, ...reorder(next)]);
        toast("Folder deleted");
      };
      if (inside.length === 0) return run();
      return setDialog({
        title: `Delete "${trunc(nameOf(i))}"?`,
        body: inside.length === 1 ? "Its 1 canvas moves back to Canvases." : `Its ${inside.length} canvases move back to Canvases.`,
        confirm: "Delete folder",
        run,
      });
    }
    const c = i.c;
    if (c.role !== "owner") {
      return setDialog({
        title: `Leave "${trunc(nameOf(i))}"?`,
        body: "You lose access to its map and documents.",
        confirm: "Leave canvas",
        run: () => {
          act([{ op: "leaveCanvas", canvas: c.id }, ...(prefs.curCanvasId === c.id ? [{ op: "preferences", patch: { curCanvasId: null } } as WorldChange] : [])]);
          toast(`Left "${trunc(nameOf(i))}"`);
        },
      });
    }
    // Only questions are counted, and only as of this page's load, so a count of 0 doesn't mean an empty canvas.
    const q = c.questionCount;
    const body =
      (q > 0 ? `Its map — ${q === 1 ? "1 question" : `${q} questions`} — is deleted. You` : "If anything is on it, you") +
      " can bring it back from Backups for 30 days" +
      (c.shared ? ", but only for yourself: the people it is shared with lose it." : ".");
    setDialog({
      title: `Delete "${trunc(nameOf(i))}"?`,
      body,
      confirm: "Delete canvas",
      run: () => {
        act([{ op: "deleteCanvas", canvas: c.id }, ...(prefs.curCanvasId === c.id ? [{ op: "preferences", patch: { curCanvasId: null } } as WorldChange] : [])]);
        toast("Canvas deleted");
      },
    });
  };

  const grid = prefs.homeView === "grid";
  const otherFolders = (c: CanvasEntry) => [...w.folders].sort((a, b) => a.ord - b.ord).filter((f) => f.id !== c.placement.folderId);

  const itemMenu = (i: Item) => (
    <div className="menu tile-menu" role="menu" onMouseDown={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      {i.kind === "folder" ? (
        <>
          <button className="menu-row" onClick={() => (setMenu(null), setRenaming(i.f.id))}>
            Rename
          </button>
          <div className="menu-divider" />
          <button className="menu-row danger" onClick={() => requestDelete(i)}>
            Delete…
          </button>
        </>
      ) : (
        <>
          {i.c.role !== "viewer" && (
            <button className="menu-row" onClick={() => (setMenu(null), setRenaming(i.c.id))}>
              Rename
            </button>
          )}
          {i.c.role === "owner" && (
            <button className="menu-row" onClick={() => (setMenu(null), toast("Sharing arrives with sign-in"))}>
              Share…
            </button>
          )}
          <div className="menu-sub-anchor" onMouseEnter={() => setSub(true)}>
            <button className={sub ? "menu-row move-row open" : "menu-row move-row"} onClick={() => setSub(true)}>
              Move to folder <span className="menu-caret">▸</span>
            </button>
            {sub && (
              <div className="menu submenu">
                {i.c.placement.folderId && (
                  <button className="menu-row" onClick={() => moveTo(i.c, null)}>
                    Canvases
                  </button>
                )}
                {otherFolders(i.c).map((f) => (
                  <button key={f.id} className="menu-row single" onClick={() => moveTo(i.c, f.id)}>
                    {f.name.trim() || "Untitled folder"}
                  </button>
                ))}
                <div className="menu-divider" />
                <button className="menu-row new-folder" onClick={() => newFolder(i.c)}>
                  New folder
                </button>
              </div>
            )}
          </div>
          <div className="menu-divider" />
          <button className="menu-row" onClick={() => (setMenu(null), backups.downloadMarkdown(i.c.id))}>
            Download as Markdown
          </button>
          <button className="menu-row" onClick={() => (setMenu(null), backups.downloadBackup(i.c.id))}>
            Download backup
          </button>
          {i.c.role === "owner" && (
            <button className="menu-row" onClick={() => (setMenu(null), backups.versions(i.c.id))}>
              Earlier versions…
            </button>
          )}
          <div className="menu-divider" />
          <button className="menu-row danger" onClick={() => requestDelete(i)}>
            {i.c.role === "owner" ? "Delete…" : "Leave…"}
          </button>
        </>
      )}
    </div>
  );

  const nameEl = (i: Item, cls: string) =>
    renaming === idOf(i) ? (
      <InlineRename className={`${cls} rename`} initial={i.kind === "canvas" ? i.c.name : i.f.name} commit={(n) => rename(i, n)} />
    ) : (
      <div
        className={cls}
        title="Double-click to rename"
        onDoubleClick={(e) => {
          e.stopPropagation();
          cancelOpen();
          if (i.kind === "canvas" && i.c.role === "viewer") return; // WS-034
          setRenaming(idOf(i));
        }}
      >
        {nameOf(i)}
      </div>
    );

  const more = (i: Item) => (
    <button
      className="tile-more"
      title={i.kind === "canvas" ? "Canvas actions" : "Folder actions"}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        cancelOpen();
        setAccountOpen(false);
        setSub(false);
        setMenu(menu === idOf(i) ? null : idOf(i));
      }}
    >
      ⋮
    </button>
  );

  return (
    <main className="workspace">
      <header className="workspace-header">
        <div className="compass" onClick={goRoot}>
          <Compass />
        </div>
        <div className="brand-text">
          <div className="title" title="Canvases" onClick={goRoot}>
            Thought Map
          </div>
        </div>
        <div className="status-slot">
          <StatusWord word={word} />
        </div>
        <div className="view-toggle">
          <button className={grid ? "view-seg" : "view-seg active"} title="Rows" onClick={() => act([{ op: "preferences", patch: { homeView: "list" } }])}>
            <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M1 2.2 H11 M1 6 H11 M1 9.8 H11" stroke="currentColor" strokeWidth="1.7" />
            </svg>
          </button>
          <button className={grid ? "view-seg active" : "view-seg"} title="Tiles" onClick={() => act([{ op: "preferences", patch: { homeView: "grid" } }])}>
            <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M1 1 H5.2 V5.2 H1 Z M6.8 1 H11 V5.2 H6.8 Z M1 6.8 H5.2 V11 H1 Z M6.8 6.8 H11 V11 H6.8 Z" fill="currentColor" />
            </svg>
          </button>
        </div>
        <NightSwitch className="icon-button" />
        {(account.email || account.groups.length > 0) && (
          <div className="account">
            <button
              className="icon-button account-button"
              title="Account"
              onClick={() => {
                cancelOpen();
                setMenu(null);
                setAccountOpen((o) => !o);
              }}
            >
              ⋮
            </button>
            {accountOpen && (
              <div className="menu" role="menu">
                {account.email && <div className="menu-email">{account.email}</div>}
                {account.groups.map((rows, i) => (
                  <Fragment key={i}>
                    {(i > 0 || account.email) && <div className="menu-divider" />}
                    {rows.map((r) => (
                      <button key={r.label} className={r.danger ? "menu-row danger" : "menu-row"} role="menuitem" onClick={() => (setAccountOpen(false), r.run())}>
                        {r.label}
                      </button>
                    ))}
                  </Fragment>
                ))}
              </div>
            )}
          </div>
        )}
      </header>
      <section className="workspace-content">
        {folder ? (
          <div className="folder-header">
            <button className="folder-back" title="Back to Canvases" onClick={goRoot}>
              ⟨
            </button>
            {renaming === folder.id ? (
              <InlineRename className="folder-name rename" initial={folder.name} commit={(n) => rename({ kind: "folder", f: folder }, n)} />
            ) : (
              <div className="folder-name" title="Double-click to rename" onDoubleClick={() => setRenaming(folder.id)}>
                {folder.name.trim() || "Untitled folder"}
              </div>
            )}
            <div className="folder-meta">{metaOf({ kind: "folder", f: folder }, w)}</div>
          </div>
        ) : (
          <>
            <h1 className="page-heading">Canvases</h1>
            {account.guest && (
              <div className="guest-line">
                {w.canvases.length > 0 ? (
                  <>
                    These canvases are only in this browser. <button onClick={account.guest.save}>Save to an account…</button>
                  </>
                ) : (
                  <>
                    Already have an account? <button onClick={account.guest.signIn}>Sign in</button>
                  </>
                )}
              </div>
            )}
          </>
        )}
        <div key={drillKey} className={grid ? "grid drill" : "list drill"} ref={content}>
          {grid ? (
            <div className="create-tile" onClick={create}>
              <svg width="16" height="16" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M7 1.5 V12.5 M1.5 7 H12.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              New canvas
            </div>
          ) : (
            <div className="create-row" onClick={create}>
              <span className="row-icon">
                <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
                  <path d="M7 1.5 V12.5 M1.5 7 H12.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </span>
              <span className="create-label">New canvas</span>
            </div>
          )}
          {items.map((i, k) => {
            const id = idOf(i);
            const target = drag.target === id;
            const press = (e: React.PointerEvent) => {
              if (renaming === id || e.button !== 0) return;
              drag.arm(e, i, () => click(i));
            };
            const line = drag.line === k ? "before" : drag.line === items.length && k === items.length - 1 ? "after" : null;
            return grid ? (
              <div key={id} className={`tile ${i.kind}${target ? " target" : ""}`} data-item={id} onPointerDown={press}>
                {line && <div className={`grid-line ${line}`} />}
                <div className="tile-face">
                  {i.kind === "folder" && <div className="folder-tab" />}
                  {i.kind === "canvas" && <Motif />}
                  {more(i)}
                  {menu === id && itemMenu(i)}
                </div>
                {nameEl(i, "tile-name")}
                <div className="tile-meta">{metaOf(i, w)}</div>
              </div>
            ) : (
              <div key={id} className={`list-row ${i.kind}${target ? " target" : ""}`} data-item={id} onPointerDown={press}>
                {line && <div className={`list-line ${line}`} />}
                <span className="row-icon">{i.kind === "folder" ? <FolderIcon /> : <CanvasIcon />}</span>
                <div className="row-text">
                  {nameEl(i, "row-name")}
                  <div className="tile-meta">{metaOf(i, w)}</div>
                </div>
                {more(i)}
                {menu === id && itemMenu(i)}
              </div>
            );
          })}
        </div>
      </section>
      {drag.chip}
      {dialog && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
          <div className="dialog" role="dialog">
            <div className="dialog-title">{dialog.title}</div>
            <div className="dialog-body">{dialog.body}</div>
            <div className="dialog-actions">
              <button className="button" onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button
                className="button dark"
                onClick={() => {
                  const d = dialog;
                  setDialog(null);
                  d.run();
                }}
              >
                {dialog.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

/** WSO-013: the container's ords rewritten as multiples of ten. */
function reorder(seq: readonly Item[], folder?: FolderId | null): WorldChange[] {
  return seq.map((i, k): WorldChange =>
    i.kind === "canvas"
      ? { op: "placement", canvas: i.c.id, patch: folder === undefined ? { ord: k * 10 } : { ord: k * 10, folderId: folder } }
      : { op: "folder", folder: { ...i.f, ord: k * 10 } },
  );
}

/** WSO-001 to WSO-015. */
function useWorkspaceDrag(
  content: React.RefObject<HTMLDivElement | null>,
  items: readonly Item[],
  view: "grid" | "list",
  w: World,
  commit: (changes: WorldChange[], movedInto: string | null) => void,
) {
  const [chip, setChip] = useState<{ name: string; meta: string; x: number; y: number; back: { x: number; y: number } | null } | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const armed = useRef(false);
  const itemsRef = useRef(items);
  useLayoutEffect(() => {
    itemsRef.current = items;
  });

  const arm = (e: React.PointerEvent, item: Item, onClick: () => void) => {
    if (armed.current) return; // WSO-025
    armed.current = true;
    const sx = e.clientX;
    const sy = e.clientY;
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const name = item.kind === "canvas" ? item.c.name.trim() || "Untitled canvas" : item.f.name.trim() || "Untitled folder";
    const meta = metaOf(item, w);
    let lifted = false;
    let folderTarget: Folder | null = null;
    let index: number | null = null;
    const compute = (x: number, y: number) => {
      folderTarget = null;
      index = null;
      const host = content.current;
      if (!host) return;
      const els = [...host.querySelectorAll<HTMLElement>("[data-item]")];
      if (item.kind === "canvas") {
        for (const node of els) {
          const it = itemsRef.current.find((i) => idOf(i) === node.dataset.item);
          if (!it || it.kind !== "folder") continue;
          const r = (node.querySelector(".tile-face") ?? node).getBoundingClientRect();
          const ix = r.width * 0.22;
          const iy = Math.min(14, r.height * 0.15);
          if (x >= r.left + ix && x <= r.right - ix && y >= r.top + iy && y <= r.bottom - iy) {
            folderTarget = it.f;
            break;
          }
        }
      }
      if (folderTarget) {
        setTarget(folderTarget.id);
        setLine(null);
        return;
      }
      setTarget(null);
      const hr = host.getBoundingClientRect();
      if (x < hr.left - 12 || x > hr.right + 12 || y < hr.top - 12 || y > hr.bottom + 48) return setLine(null);
      const others = els.filter((n) => n.dataset.item !== idOf(item));
      let k = others.length;
      for (let j = 0; j < others.length; j++) {
        const r = others[j].getBoundingClientRect();
        if (view === "list") {
          if (r.top + r.height / 2 > y) {
            k = j;
            break;
          }
        } else {
          const face = (others[j].querySelector(".tile-face") ?? others[j]).getBoundingClientRect();
          if (face.top - 12 > y || (r.bottom + 12 >= y && face.left + face.width / 2 > x)) {
            k = j;
            break;
          }
        }
      }
      index = k;
      // The line is drawn against the full list: map back to the rendered index.
      const shownIdx = k < others.length ? els.indexOf(others[k]) : els.length;
      setLine(shownIdx);
    };
    const move = (ev: PointerEvent) => {
      if (!lifted && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      lifted = true;
      compute(ev.clientX, ev.clientY);
      setChip({ name, meta: folderTarget ? `Release to move into "${folderTarget.name.trim() || "Untitled folder"}"` : meta, x: ev.clientX, y: ev.clientY, back: null });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      armed.current = false;
      setTarget(null);
      setLine(null);
      if (!lifted) return onClick();
      if (!itemsRef.current.some((i) => idOf(i) === idOf(item))) return setChip(null); // WSO-024
      if (folderTarget && item.kind === "canvas") {
        setChip(null);
        const dest = folderTarget;
        const inside = sequence(w, dest.id);
        commit([{ op: "placement", canvas: item.c.id, patch: { folderId: dest.id, ord: firstSlot(inside, item.c.id) } }], dest.name);
        return;
      }
      if (index === null) {
        setChip((c) => (c ? { ...c, back: { x: rect.left - 14, y: rect.top - 12 } } : c));
        setTimeout(() => setChip(null), 210);
        return;
      }
      setChip(null);
      const seq = itemsRef.current.filter((i) => idOf(i) !== idOf(item));
      seq.splice(index, 0, item);
      const folder = item.kind === "canvas" ? undefined : undefined;
      commit(reorder(seq, folder), null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const chipEl = chip && (
    <div className={chip.back ? "drag-chip ws-chip snap-back" : "drag-chip ws-chip"} style={chip.back ? { left: chip.back.x + 14, top: chip.back.y + 12 } : { left: chip.x + 14, top: chip.y + 12 }}>
      <div className="drag-chip-name">{chip.name}</div>
      <div className="drag-chip-meta">{chip.meta}</div>
    </div>
  );
  return { arm, chip: chipEl, target, line };
}

/** CWS-020: the name made editable in place. */
function InlineRename({ initial, commit, className }: { initial: string; commit: (name: string | null) => void; className: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const [value, setValue] = useState(initial);
  useLayoutEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    commit(v);
  };
  return (
    <input
      ref={ref}
      className={className}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") finish(value);
        if (e.key === "Escape") finish(null);
      }}
      onBlur={() => finish(value)}
    />
  );
}

/** CWS-012. */
function Motif() {
  return (
    <svg className="motif" viewBox="0 0 200 82" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path d="M 71 23 L 130 31.5 M 71 23 L 79 54.5 M 130 31.5 L 141 60" stroke={paint("#9A7B4F", "stroke")} strokeWidth="1" fill="none" />
      <rect x="52" y="15" width="38" height="16" rx="2" fill={paint("#F7D774", "fill")} />
      <rect x="112" y="24" width="36" height="15" rx="2" fill={paint("#FCE7DA", "fill")} />
      <rect x="62" y="47" width="34" height="15" rx="2" fill={paint("#DDEFE7", "fill")} />
      <rect x="122" y="52" width="38" height="16" rx="2" fill={paint("#F7D774", "fill")} />
    </svg>
  );
}
function FolderIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 13 V3.5 H6.8 L8.4 5.6 H14 V13 Z" stroke="currentColor" strokeWidth="1.3" fill="none" />
    </svg>
  );
}
function CanvasIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 3.5 H14 V12.5 H2 Z" stroke="currentColor" strokeWidth="1.3" fill="none" />
      <path d="M7 3.5 V12.5 M2 8.4 H14" stroke="currentColor" strokeWidth="0.8" opacity="0.5" />
    </svg>
  );
}
