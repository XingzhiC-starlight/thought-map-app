import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Backup } from "@/lib/archive/api";
import type { CanvasId } from "@/lib/model";
import type { CanvasEntry } from "@/lib/world";
import { Backups } from "./Backups";
import { datedFile } from "./download";

const NOON = new Date(2026, 11, 22, 12, 0);
beforeEach(() => void vi.useFakeTimers({ now: NOON, toFake: ["Date"] }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const trip = "trip" as CanvasId;
const packing = "packing" as CanvasId;
const hoursAgo = (n: number) => new Date(NOON.getTime() - n * 3_600_000);
const backup = (id: string, canvas: CanvasId, name: string, hours: number, questionCount = 2): Backup => ({ id, canvas, name, takenAt: hoursAgo(hours), questionCount });
const ALL = [backup("b1", trip, "Trip plan", 1, 42), backup("b2", packing, "Packing", 20, 1), backup("b3", trip, "Trip", 26), backup("b4", trip, "Trip", 24 * 9)];

function setup(props: Partial<Parameters<typeof Backups>[0]> = {}) {
  const all = { backups: ALL, canvases: [{ id: trip, name: "Trip plan 2" } as CanvasEntry], at: null, restore: vi.fn(async () => true), close: vi.fn(), toast: vi.fn(), ...props };
  const view = render(<Backups {...all} />);
  return { ...all, view, user: userEvent.setup() };
}
const list = () => [...document.querySelectorAll(".backup-list > *")].map((e) => e.textContent!.replace(/\s/g, " "));

it("lists deleted canvases in a group of their own, then the others under today's name, each at its newest backup", () => {
  setup();
  expect(screen.getByRole("dialog", { name: "Backups" })).toBeTruthy();
  expect(list()).toEqual(["Recently deleted", "PackingYesterday, 4:00 PM", "Canvases", "Trip plan 2Today, 11:00 AM"]);
});

it("shows one canvas's versions and goes back to all of them", async () => {
  const { user } = setup();
  await user.click(screen.getByRole("button", { name: /Trip plan 2/ }));
  expect(screen.getByRole("dialog", { name: 'Earlier versions of "Trip plan 2"' })).toBeTruthy();
  expect(list()).toEqual(["Today, 11:00 AM · 42 questionsRestore", "Yesterday, 10:00 AM · 2 questionsRestore", "Dec 13, 12:00 PM · 2 questionsRestore"]);
  expect(screen.getByText(/leaves this one as it is/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "All backups" }));
  await user.click(screen.getByRole("button", { name: /Packing/ }));
  expect(list()).toEqual(["Yesterday, 4:00 PM · 1 questionRestore"]);
  expect(screen.queryByText(/leaves this one as it is/)).toBeNull();
});

it("restores once, with every button inert meanwhile, then closes", async () => {
  let finish: (ok: boolean) => void = () => {};
  const restore = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
  const { user, close } = setup({ at: trip, restore });
  await user.click(screen.getByRole("button", { name: "Restore Yesterday, 10:00 AM" }));
  expect(restore).toHaveBeenCalledExactlyOnceWith(ALL[2]);
  const buttons = within(document.querySelector<HTMLElement>(".backup-list")!).getAllByRole<HTMLButtonElement>("button");
  expect(buttons.every((b) => b.disabled)).toBe(true);
  expect(close).not.toHaveBeenCalled();
  finish(true);
  await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
});

it("a failed restore keeps the dialog open with a note, or toasts it once the dialog is closed", async () => {
  const { user, close } = setup({ at: trip, restore: async () => false });
  await user.click(screen.getByRole("button", { name: "Restore Today, 11:00 AM" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Couldn't restore it — try again in a moment.");
  expect(close).not.toHaveBeenCalled();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Restore Today, 11:00 AM" }).disabled).toBe(false);
  cleanup();

  let finish: (ok: boolean) => void = () => {};
  const late = setup({ at: trip, restore: () => new Promise((resolve) => (finish = resolve)) });
  await late.user.click(screen.getByRole("button", { name: "Restore Today, 11:00 AM" }));
  late.view.unmount();
  finish(false);
  await vi.waitFor(() => expect(late.toast).toHaveBeenCalledWith("Couldn't restore it — try again in a moment."));
});

it("says when there is nothing to show, and when the backups can't be reached", () => {
  const sentence = (props: Parameters<typeof setup>[0]) => (setup(props), list().join() + (cleanup(), ""));
  expect(sentence({ backups: [] })).toBe("No backups yet.");
  expect(sentence({ backups: [ALL[1]], at: trip })).toBe("No backups of this canvas yet.");
  expect(sentence({ backups: "failed" })).toBe("Thought Map couldn't reach your backups. Close this and try again.");
  expect(sentence({ backups: "loading" })).toBe("");
});

it("closes on Esc and on a press outside, and keeps every key from the page behind it", async () => {
  const { user, close } = setup();
  const behind = vi.fn();
  document.addEventListener("keydown", behind);
  await user.keyboard("n{Escape}");
  document.removeEventListener("keydown", behind);
  expect(behind).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
  await user.click(screen.getByRole("dialog"));
  expect(close).toHaveBeenCalledOnce();
  await user.click(document.querySelector(".dialog-backdrop")!);
  expect(close).toHaveBeenCalledTimes(2);
});

it("names a download after the canvas and the day, in characters a file system can hold", () => {
  expect(datedFile("Trip plan", NOON, "md")).toBe("Trip plan 2026-12-22.md");
  expect(datedFile(' a/b\\c:d*e?"f"<g>|h ', new Date(2027, 0, 5), "thought-map.json")).toBe("a-b-c-d-e--f--g--h 2027-01-05.thought-map.json");
  expect(datedFile("  ", NOON, "md")).toBe("Untitled canvas 2026-12-22.md");
});
