import { useEffect, useRef } from "react";
import { PALETTE, type ShapeKind } from "@/lib/model";
import { useCanvas, useCanvasView, useWorld } from "@/lib/store";
import { useCtl } from "./controller";
import { SHAPE_GLYPHS, SHAPE_NAMES, SHAPE_ORDER } from "./geometry";
import { paint } from "@/lib/paint";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { useShell, type ShellState } from "./shell";

// The dock and its flyouts, the zoom widget, MAP SETTINGS and the VIEWING MAP pill.

export const COLOR_NAMES: Record<string, string> = { "#F7D774": "Yellow", "#FCE7DA": "Peach", "#EBE3F0": "Lilac", "#DDEFE7": "Sage" };
export const SLASH = "linear-gradient(135deg, var(--surface) 45%, var(--danger) 45%, var(--danger) 55%, var(--surface) 55%)";

const tool = (s: ShellState) => s.tool;
const flyout = (s: ShellState) => s.flyout;

/** Closes on an outside mousedown (CANVAS-036, SEL-021). */
export function useOutside(ref: React.RefObject<HTMLElement | null>, close: () => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [ref, close, active]);
}

export function ShapeGlyph({ kind, size = 18, stroke = "currentColor", width = 1.5 }: { kind: ShapeKind; size?: number; stroke?: string; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      <path d={SHAPE_GLYPHS[kind]} fill="none" stroke={stroke} strokeWidth={width} strokeLinejoin="round" />
    </svg>
  );
}

/** COMP-040 to COMP-042, CANVAS-001 to CANVAS-008. */
export function Dock() {
  const ctl = useCtl();
  const t = useShell(tool);
  const f = useShell(flyout);
  const prefs = useWorld((w) => w.preferences);
  const depth = useCanvasDepth();
  const color = COLOR_NAMES[prefs.qColor]?.toLowerCase() ?? "yellow";
  return (
    <div className="dock" onPointerDown={(e) => e.stopPropagation()}>
      <button className={t === "select" ? "dock-button active" : "dock-button"} title="Select — V" onClick={() => ctl.arm("select")}>
        <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 1.5 L3.5 13.8 L6.8 10.6 L8.7 15 L10.9 14.05 L9 9.7 L13.6 9.4 Z" fill="currentColor" />
        </svg>
      </button>
      <button
        className={t === "question" ? "dock-button active" : "dock-button"}
        title={`Question — Q · places one in ${color}, then back to Select · click for colors`}
        onClick={() => ctl.arm("question", "toggle")}
      >
        ?
        <span className="dock-swatch" style={{ background: paint(prefs.qColor, "fill") }} />
      </button>
      <button
        className={t === "shape" ? "dock-button active" : "dock-button"}
        title={`Shape — S · places one ${SHAPE_NAMES[prefs.shapeKind].toLowerCase()}, then back to Select · click for the library`}
        onClick={() => ctl.arm("shape", "toggle")}
      >
        <ShapeGlyph kind={prefs.shapeKind} size={17} width={1.7} />
        {prefs.shapeColor !== "none" && <span className="dock-swatch" style={{ background: paint(prefs.shapeColor, "fill") }} />}
      </button>
      <button className={t === "text" ? "dock-button active" : "dock-button"} title="Text — T" onClick={() => ctl.arm("text")}>
        T
      </button>
      <div className="dock-divider" />
      <button className="dock-button" title="Undo — ⌘Z" disabled={depth.undo === 0} onClick={() => ctl.undo()}>
        ↺
      </button>
      <button className="dock-button" title="Redo — ⇧⌘Z" disabled={depth.redo === 0} onClick={() => ctl.undo(true)}>
        ↻
      </button>
      {f === "question" && (
        <div className="flyout" style={{ top: 42 }}>
          <div className="flyout-row">
            {PALETTE.map((c) => (
              <button
                key={c}
                className={prefs.qColor === c ? "swatch active" : "swatch"}
                style={{ background: paint(c, "fill") }}
                title={c === "#F7D774" ? "Yellow — factory default" : COLOR_NAMES[c]}
                onClick={() => ctl.pickQuestionColor(c)}
              />
            ))}
          </div>
        </div>
      )}
      {f === "shape" && (
        <div className="flyout shape-flyout" style={{ top: 56 }}>
          <div className="shape-grid">
            {SHAPE_ORDER.map((k) => (
              <button key={k} className={prefs.shapeKind === k ? "shape-cell active" : "shape-cell"} title={SHAPE_NAMES[k]} onClick={() => ctl.pickShapeKind(k)}>
                <ShapeGlyph kind={k} />
              </button>
            ))}
          </div>
          <div className="flyout-divider" />
          <div className="flyout-row">
            {["none", ...PALETTE].map((c) => (
              <button
                key={c}
                className={prefs.shapeColor === c ? "swatch active" : "swatch"}
                style={{ background: c === "none" ? SLASH : paint(c, "fill") }}
                title={c === "none" ? "No fill (default)" : COLOR_NAMES[c]}
                onClick={() => ctl.pickShapeColor(c)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** The canvas stack's depth, live. */
function useCanvasDepth() {
  const session = useCanvas();
  // Every act and undo changes the view, so re-reading on each view is enough.
  useCanvasView((v) => v);
  return session.depth("canvas");
}

/** COMP-049, CANVAS-031, CANVAS-032. */
export function ZoomWidget() {
  const ctl = useCtl();
  const zoom = useShell((s) => s.zoom);
  const settings = useShell((s) => s.settings);
  const center = () => {
    const { w, h } = ctl.shell.get().viewport;
    return { x: w / 2, y: h / 2 };
  };
  return (
    <div className="zoom-widget" onPointerDown={(e) => e.stopPropagation()}>
      <button className="zoom-button" onClick={() => ctl.zoomAbout(center(), 1 / 1.25)}>
        −
      </button>
      <button className="zoom-percent" title="Zoom to fit" onClick={() => ctl.zoomToFit()}>
        {Math.round(zoom * 100)}%
      </button>
      <button className="zoom-button" onClick={() => ctl.zoomAbout(center(), 1.25)}>
        +
      </button>
      <div className="zoom-divider" />
      <button
        className={settings ? "zoom-gear open" : "zoom-gear"}
        title="Map settings"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => ctl.shell.set({ settings: !ctl.shell.get().settings, popover: null, flyout: null })}
      >
        <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M1.5 4.2 H12.5 M1.5 9.8 H12.5" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="9.2" cy="4.2" r="2.1" fill="var(--surface-raised)" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="4.8" cy="9.8" r="2.1" fill="var(--surface-raised)" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </button>
    </div>
  );
}

/** COMP-052, CANVAS-034 to CANVAS-036. */
export function MapSettingsPanel() {
  const ctl = useCtl();
  const settings = useWorld((w) => w.preferences.settings);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => ctl.shell.set({ settings: false }));
  const toggle = (key: "showTypeBadge" | "grid") => ctl.setPrefs({ settings: { ...settings, [key]: !settings[key] } });
  const account = ctl.account;
  return (
    <div className="map-settings" ref={ref} onPointerDown={(e) => e.stopPropagation()}>
      <div className="eyebrow">Map settings</div>
      <button className="check-row" onClick={() => toggle("showTypeBadge")}>
        <span className={settings.showTypeBadge ? "check on" : "check"}>{settings.showTypeBadge ? "✓" : ""}</span>Show type badge on questions
      </button>
      <button className="check-row" onClick={() => toggle("grid")}>
        <span className={settings.grid ? "check on" : "check"}>{settings.grid ? "✓" : ""}</span>Grid
      </button>
      <div className="settings-note">Question colors live on the Question tool in the dock.</div>
      <div className="account-rows">
        <div className="eyebrow">Appearance</div>
        <ThemeSwitch />
      </div>
      {(account.email || account.signOut || account.deleteAccount) && (
        <div className="account-rows">
          {account.email && <div className="account-email">{account.email}</div>}
          {account.signOut && (
            <button className="account-row" onClick={account.signOut}>
              Sign out
            </button>
          )}
          {account.deleteAccount && (
            <button className="account-row danger" onClick={account.deleteAccount}>
              Delete account…
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** COMP-050, SPLIT-029. */
export function ViewingPill() {
  return (
    <div className="viewing-pill">
      <svg width="11" height="11" viewBox="0 0 14 14" aria-hidden="true">
        <path d="M1.2 7 Q7 1.8 12.8 7 Q7 12.2 1.2 7 Z" stroke="currentColor" strokeWidth="1.3" fill="none" />
        <circle cx="7" cy="7" r="1.7" fill="currentColor" />
      </svg>
      Viewing map
    </div>
  );
}
