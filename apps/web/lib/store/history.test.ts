import { describe, expect, it } from "vitest";
import { create, remove, set, type GroupName, type ItemId, type NodeId, type SetChange, type Version } from "@/lib/model";
import { STACK_DEPTH, createStacks, extendRun, planStep, recordStep, type Knowledge, type Step } from "./history";

const n = "n1" as NodeId;
const v = (x: number) => x as Version;

type Fact = { version: number; foreignSince: number; shown?: unknown; deleted?: boolean };
function knowledge(facts: Record<string, Fact>): Knowledge {
  const key = (id: ItemId, group: GroupName) => `${id}:${group}`;
  const items: Record<string, { version: number; foreignSince: number; deleted: boolean }> = {};
  for (const [k, f] of Object.entries(facts)) {
    const id = k.split(":")[0];
    const item = (items[id] ??= { version: 0, foreignSince: 0, deleted: false });
    item.version = Math.max(item.version, f.version);
    item.foreignSince = Math.max(item.foreignSince, f.foreignSince);
    if (f.deleted) item.deleted = true;
  }
  return {
    group: (id, group) => {
      const f = facts[key(id, group)];
      return f && { version: v(f.version), foreignSince: v(f.foreignSince) };
    },
    shown: (id, group) => {
      const f = facts[key(id, group)];
      return f?.shown === undefined ? undefined : (set(id as NodeId, group as "text", f.shown as { text: string }) as SetChange);
    },
    item: (id) => {
      const i = items[id];
      return i && { version: v(i.version), foreignSince: v(i.foreignSince), deleted: i.deleted };
    },
  };
}

describe("recordStep", () => {
  it("records the before-value and the version the act was based on, leaving offStack changes out", () => {
    const before = knowledge({ "n1:text": { version: 5, foreignSince: 0, shown: { text: "old" } }, "n1:box": { version: 2, foreignSince: 0 } });
    const made = create("node", { text: "", x: 0, y: 0, w: 60, h: 36, style: {} as never, type: "shape", z: "V" as never });
    const step = recordStep([set(n, "text", { text: "new" }), { ...set(n, "box", { x: 1, y: 1, w: 60, h: 36 }), offStack: true }, made, remove("n2" as NodeId)], before, "memo", null);
    expect(step.entries).toEqual([
      { do: "write", change: set(n, "text", { text: "old" }), basedOn: 5 },
      { do: "delete", id: made.id, basedOn: 0 },
      { do: "restore", id: "n2" },
    ]);
    expect(step.memo).toBe("memo");
  });
});

describe("planStep (CANVAS-040, EDIT-082)", () => {
  const step: Step = { entries: [{ do: "write", change: set(n, "text", { text: "old" }), basedOn: v(5) }], memo: null, run: null };

  it("writes the group back when no one else saved it since, with an inverse based on now", () => {
    const now = knowledge({ "n1:text": { version: 6, foreignSince: 0, shown: { text: "new" } } });
    const plan = planStep(step, now);
    expect(plan?.edits).toEqual([set(n, "text", { text: "old" })]);
    expect(plan?.inverse.entries).toEqual([{ do: "write", change: set(n, "text", { text: "new" }), basedOn: 6 }]);
  });

  it("skips a group another writer saved after the base, and a foreign save before the base does not count", () => {
    expect(planStep(step, knowledge({ "n1:text": { version: 9, foreignSince: 9, shown: { text: "theirs" } } }))).toBeNull();
    expect(planStep(step, knowledge({ "n1:text": { version: 5, foreignSince: 4, shown: { text: "x" } } }))).not.toBeNull();
    expect(planStep(step, knowledge({ "n1:text": { version: 5, foreignSince: 5, shown: { text: "x" } } }))).not.toBeNull();
  });

  it("the user's own later saves never block the step", () => {
    const own = knowledge({ "n1:text": { version: 40, foreignSince: 3, shown: { text: "mine again" } } });
    expect(planStep(step, own)?.edits).toHaveLength(1);
  });

  it("skips writes to a deleted or unknown item", () => {
    expect(planStep(step, knowledge({ "n1:text": { version: 5, foreignSince: 0, shown: { text: "x" }, deleted: true } }))).toBeNull();
    expect(planStep(step, knowledge({}))).toBeNull();
  });

  it("undoes a creation only while nobody else saved any group since; undoing a deletion restores", () => {
    const made: Step = { entries: [{ do: "delete", id: n, basedOn: v(0) }], memo: null, run: null };
    expect(planStep(made, knowledge({ "n1:text": { version: 3, foreignSince: 0 } }))?.edits).toEqual([remove(n)]);
    expect(planStep(made, knowledge({ "n1:text": { version: 3, foreignSince: 0 }, "n1:box": { version: 8, foreignSince: 8 } }))).toBeNull();
    const deleted: Step = { entries: [{ do: "restore", id: n }], memo: null, run: null };
    const plan = planStep(deleted, knowledge({ "n1:text": { version: 12, foreignSince: 0, deleted: true } }));
    expect(plan?.edits).toEqual([{ op: "restore", id: n }]);
    expect(plan?.inverse.entries).toEqual([{ do: "delete", id: n, basedOn: 12 }]);
    expect(planStep(deleted, knowledge({ "n1:text": { version: 12, foreignSince: 0 } }))).toBeNull();
  });

  it("applies what is left and drops the rest in one step", () => {
    const two: Step = {
      entries: [
        { do: "write", change: set(n, "text", { text: "old" }), basedOn: v(5) },
        { do: "write", change: set(n, "box", { x: 0, y: 0, w: 60, h: 36 }), basedOn: v(5) },
      ],
      memo: "m",
      run: null,
    };
    const now = knowledge({ "n1:text": { version: 9, foreignSince: 9, shown: { text: "theirs" } }, "n1:box": { version: 6, foreignSince: 0, shown: { x: 1 } } });
    const plan = planStep(two, now);
    expect(plan?.edits).toEqual([set(n, "box", { x: 0, y: 0, w: 60, h: 36 })]);
    expect(plan?.inverse.memo).toBe("m");
  });
});

describe("extendRun (EDIT-081)", () => {
  const run = (lastAt: number, sealed = false, until: "pause" | "release" = "pause") => ({ field: "n1:text", until, lastAt, sealed });
  const typed = (text: string, at: number): Step => ({ entries: [{ do: "write", change: set(n, "text", { text }), basedOn: v(1) }], memo: at, run: run(at) });

  it("absorbs the next keystroke within a second and keeps the earliest before-value and memo", () => {
    const joined = extendRun(typed("a", 0), typed("ab", 400), 400);
    expect(joined?.entries).toEqual([{ do: "write", change: set(n, "text", { text: "a" }), basedOn: 1 }]);
    expect(joined?.memo).toBe(0);
    expect(joined?.run?.lastAt).toBe(400);
  });

  it("ends the run at a pause, a seal, a different field, or no run at all", () => {
    expect(extendRun(typed("a", 0), typed("ab", 1500), 1500)).toBeNull();
    expect(extendRun({ ...typed("a", 0), run: run(0, true) }, typed("ab", 100), 100)).toBeNull();
    expect(extendRun(typed("a", 0), { ...typed("ab", 100), run: { ...run(100), field: "n2:text" } }, 100)).toBeNull();
    expect(extendRun({ ...typed("a", 0), run: null }, typed("ab", 100), 100)).toBeNull();
  });

  it("a release-ended run (the node editor, CANVAS-039) absorbs across any pause", () => {
    const a = { ...typed("a", 0), run: run(0, false, "release") };
    const b = { ...typed("ab", 5000), run: run(5000, false, "release") };
    expect(extendRun(a, b, 5000)?.run?.lastAt).toBe(5000);
  });
});

describe("the stacks", () => {
  it("record clears redo, holds 80 steps, and sealRuns closes the open run", () => {
    const stacks = createStacks();
    const step = (i: number): Step => ({ entries: [], memo: i, run: { field: "f", until: "pause", lastAt: 0, sealed: false } });
    for (let i = 0; i < STACK_DEPTH + 5; i++) stacks.record("canvas", step(i));
    expect(stacks.depth("canvas")).toEqual({ undo: STACK_DEPTH, redo: 0 });
    expect(stacks.popUndo("canvas")?.memo).toBe(STACK_DEPTH + 4);
    stacks.pushRedo("canvas", step(1));
    expect(stacks.depth("canvas").redo).toBe(1);
    stacks.record("canvas", step(99));
    expect(stacks.depth("canvas").redo).toBe(0);
    stacks.sealRuns();
    expect(stacks.peekUndo("canvas")?.run?.sealed).toBe(true);
    expect(stacks.depth({ page: "d1" as never })).toEqual({ undo: 0, redo: 0 });
  });
});
