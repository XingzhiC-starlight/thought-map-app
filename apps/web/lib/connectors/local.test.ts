import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_CONTENT, PALETTE, buildView, createAt, project, type CanvasId, type CanvasView, type DocId, type NodeId, type Origin, type PositionKey } from "@/lib/model";
import type { CardFeed, CardSource } from "./feed";
import { cardSource, linkCanvas, linkedCanvas, loadFiled, saveFiled, selfLink, type Filed } from "./local";

const CANVAS = "c0ffee00-0000-4000-8000-000000000001" as CanvasId;
const KEY = `thought-map:ideator:filed:${CANVAS}:ideator-local`;

function storage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  };
}

describe("the archive snapshot (NEW-86)", () => {
  let store: ReturnType<typeof storage>;
  beforeEach(() => {
    store = storage();
    vi.stubGlobal("localStorage", store);
  });
  afterEach(() => vi.unstubAllGlobals());

  const filed: Filed = new Map([
    ["n1" as NodeId, { archive: "a1" as DocId, x: 24, y: -48.5 }],
    ["n2" as NodeId, { archive: "a0" as DocId, x: 0, y: 136 }],
  ]);

  it("reads back what it saved, per canvas and source", () => {
    saveFiled(CANVAS, "ideator-local", filed);
    expect(loadFiled(CANVAS, "ideator-local")).toEqual(filed);
    expect(loadFiled(CANVAS, "other")).toEqual(new Map());
    expect(JSON.parse(store.items.get(KEY)!)).toEqual([
      { id: "n1", archive: "a1", x: 24, y: -48.5 },
      { id: "n2", archive: "a0", x: 0, y: 136 },
    ]);
  });

  it("reads nothing saved, or a value with any malformed entry, as empty", () => {
    expect(loadFiled(CANVAS, "ideator-local")).toEqual(new Map());
    const good = { id: "n1", archive: "a1", x: 24, y: 0 };
    for (const bad of [
      "not json",
      JSON.stringify({ archive: "a1", ids: ["n1"] }),
      JSON.stringify([good, { id: "n2", archive: "a1", x: "24", y: 0 }]),
      JSON.stringify([good, { id: "n2", archive: "a1", x: null, y: 0 }]),
      JSON.stringify([good, { id: "n2", x: 24, y: 0 }]),
      JSON.stringify([good, null]),
    ]) {
      store.items.set(KEY, bad);
      expect(loadFiled(CANVAS, "ideator-local")).toEqual(new Map());
    }
  });

  it("saving an empty snapshot removes the saved value", () => {
    saveFiled(CANVAS, "ideator-local", filed);
    saveFiled(CANVAS, "ideator-local", new Map());
    expect(store.items.has(KEY)).toBe(false);
  });
});

describe("where the cards come from (NEW-89)", () => {
  const BRIDGE = "http://127.0.0.1:55340";
  const app = { postMessage: async () => null };
  let store: ReturnType<typeof storage>;
  beforeEach(() => {
    store = storage();
    vi.stubGlobal("localStorage", store);
    vi.stubGlobal("history", { state: null, replaceState: vi.fn() });
    vi.stubGlobal("location", { href: "https://thought-map-six.vercel.app/" });
    vi.stubEnv("VITE_IDEATOR_BRIDGE", "");
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  /** A fresh page load: the answer is worked out once. */
  const load = async () => (await import("./local")).cardSource();

  it("is the app when the page runs in it, whatever the build or this browser say", async () => {
    vi.stubGlobal("webkit", { messageHandlers: { ideator: app } });
    vi.stubEnv("VITE_IDEATOR_BRIDGE", BRIDGE);
    store.items.set("thought-map:ideator:bridge", BRIDGE);
    expect(await load()).toEqual({ kind: "app", app });
  });

  it("without the app's handler is the bridge this browser or the build turned on, else nothing", async () => {
    vi.stubGlobal("webkit", { messageHandlers: {} });
    expect(await load()).toBeNull();

    vi.stubGlobal("location", { href: "https://thought-map-six.vercel.app/?ideator=on" });
    vi.resetModules();
    expect(await load()).toEqual({ kind: "loopback", base: BRIDGE });
    expect(history.replaceState).toHaveBeenCalledWith(null, "", new URL("https://thought-map-six.vercel.app/"));

    store.items.clear();
    vi.stubGlobal("location", { href: "https://thought-map-six.vercel.app/" });
    vi.stubEnv("VITE_IDEATOR_BRIDGE", "http://localhost:4000");
    vi.resetModules();
    expect(await load()).toEqual({ kind: "loopback", base: "http://localhost:4000" });
  });

  it("is the same object on every ask, so one watch serves the tab", () => {
    vi.stubGlobal("webkit", { messageHandlers: { ideator: app } });
    expect(cardSource()).toBe(cardSource());
  });
});

describe("a map that holds the cards links itself in the app (NEW-89)", () => {
  const OTHER = "c0ffee00-0000-4000-8000-000000000002" as CanvasId;
  const inApp: CardSource = { kind: "app", app: { postMessage: async () => null } };
  const feed: CardFeed = { source: { id: "ideator-local", name: "Ideator Local" }, cards: [{ ref: "2026-12-01 090001", title: "One", rev: "r1", blocks: [] }] };
  const holding = (type: "question" | "shape", source: string, ref: string): CanvasView => {
    const origin: Origin = { source, ref, rev: "r1", applied: "", place: "", grouped: false, was: "" };
    const style = { shape: "square", fill: PALETTE[0], textColor: "#2D2D2D", borderColor: "none", borderStyle: "solid", textSize: 14, bold: false, align: "center", opacity: 100 } as const;
    return project(buildView(EMPTY_CONTENT), [createAt("node", "n1" as NodeId, { type, text: "One", x: 0, y: 0, w: 210, h: 88, z: "a0" as PositionKey, style, origin })]);
  };
  const held = holding("question", "ideator-local", "2026-12-01 090001");

  let store: ReturnType<typeof storage>;
  beforeEach(() => {
    store = storage();
    vi.stubGlobal("localStorage", store);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("links the map where no choice was ever made", () => {
    selfLink(inApp, CANVAS, held, feed);
    expect(linkedCanvas()).toBe(CANVAS);
  });

  it("doesn't in a browser, which links by hand", () => {
    selfLink({ kind: "loopback", base: "http://127.0.0.1:55340" }, CANVAS, held, feed);
    expect(linkedCanvas()).toBeNull();
  });

  it("doesn't once a choice was made: another map, or none", () => {
    linkCanvas(OTHER);
    selfLink(inApp, CANVAS, held, feed);
    expect(linkedCanvas()).toBe(OTHER);

    linkCanvas(null);
    selfLink(inApp, CANVAS, held, feed);
    expect(linkedCanvas()).toBeNull();
  });

  it("doesn't on a map that holds no question from these cards", () => {
    for (const view of [
      buildView(EMPTY_CONTENT),
      holding("question", "other-source", "2026-12-01 090001"),
      holding("question", "ideator-local", "2026-11-30 120000"),
      holding("shape", "ideator-local", "2026-12-01 090001"),
    ]) {
      selfLink(inApp, CANVAS, view, feed);
      expect(linkedCanvas()).toBeNull();
    }
    expect(store.items.size).toBe(0);
  });
});
