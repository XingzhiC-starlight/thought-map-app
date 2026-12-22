import "fake-indexeddb/auto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadAsNewUser } from "@/lib/auth";
import { devClient } from "@/tests/dev-backend";
import { sessionOf, TAKEN, WRONG_CODE } from "@/tests/fake-auth";
import { webLocks } from "@/tests/web-locks";
import App from "./App";

// Who the page starts as, and what a new session does to it (ACCT-008, ACCT-034 to ACCT-038). One dev
// client is one tab: the session and the rows are in localStorage, so the next client finds them.

let client: SupabaseClient;
vi.mock("@/lib/supabase", () => ({
  get supabase() {
    return client;
  },
}));
vi.mock("@/lib/auth", async (original) => ({
  ...(await original<typeof import("@/lib/auth")>()),
  reloadAsNewUser: vi.fn(() => window.history.replaceState("changed-user", "")),
}));

const TICKET = "thought-map-guest-ticket";
const user = userEvent.setup();

beforeEach(() => {
  Object.defineProperty(navigator, "locks", { value: webLocks(), configurable: true });
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.mocked(reloadAsNewUser).mockClear();
  client = devClient();
});
afterEach(() => {
  cleanup();
  delete (window as { webkit?: unknown }).webkit;
});

/** Opens the page in this browser again. */
function load(hash = "") {
  cleanup();
  if (hash) window.history.replaceState(null, "", `/${hash}`);
  client = devClient();
  render(<App />);
}
const linkFor = (id: string, email: string) => {
  const { access_token, refresh_token } = sessionOf({ id, email, is_anonymous: false });
  return `#${new URLSearchParams({ access_token, refresh_token, type: "magiclink" })}`;
};

const newCanvas = async (name: string) => void (await client.from("canvases").insert({ id: crypto.randomUUID(), name }));
/** A guest with one canvas, on the Canvases page. */
async function guestWithCanvas() {
  await client.auth.signInAnonymously();
  await newCanvas("Trip");
  load();
  await screen.findByText("Trip");
}
const userId = async () => (await client.auth.getSession()).data.session?.user.id;

const button = (name: string) => screen.getByRole("button", { name });
/** NEW-87: the rows every user has. */
const BACKUPS = ["Backups…", "Download everything", "Restore from a file…"];
/** What the account menu says, from the top. */
async function menu() {
  await user.click(screen.getByTitle("Account"));
  const rows = [...screen.getByRole("menu").children].filter((c) => c.className !== "menu-divider").map((c) => c.textContent);
  await user.click(screen.getByTitle("Account"));
  return rows;
}

/** Types the address and the code into whichever form is open. */
async function enterCode(address: string, code = "123456") {
  await user.type(await screen.findByRole("textbox", { name: "Email" }), `${address}{Enter}`);
  await user.type(await screen.findByRole("textbox", { name: "Code" }), `${code}{Enter}`);
}

describe("a guest", () => {
  it("starts without an account and is offered one, never Sign out", async () => {
    load();
    expect(await screen.findByText("Already have an account?")).toBeTruthy();
    expect(await menu()).toEqual(["Save to an account…", ...BACKUPS]);
    expect(await userId()).toBe("dev-user");
  });

  it("saves to a new address in place: the same user, no reload", async () => {
    await guestWithCanvas();
    expect(screen.getByText(/These canvases are only in this browser\./)).toBeTruthy();
    await user.click(button("Save to an account…"));
    await enterCode("mei@example.com");
    expect((await screen.findByText("Saved to mei@example.com")).className).toBe("toast");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText(/only in this browser/)).toBeNull();
    expect(await menu()).toEqual(["mei@example.com", "Sign out", ...BACKUPS]);
    expect(await userId()).toBe("dev-user");
    expect(reloadAsNewUser).not.toHaveBeenCalled();
  });

  it("whose address has an account signs in to it, and the canvases come along", async () => {
    await guestWithCanvas();
    await user.click(button("Save to an account…"));
    await enterCode(TAKEN);
    await waitFor(() => expect(reloadAsNewUser).toHaveBeenCalledOnce());
    expect(localStorage.getItem(TICKET)).not.toBeNull();

    load();
    expect(await screen.findByText(`Signed in as ${TAKEN}`)).toBeTruthy();
    expect(screen.getByText("Trip")).toBeTruthy();
    expect(await menu()).toEqual([TAKEN, "Sign out", ...BACKUPS]);
    expect(localStorage.getItem(TICKET)).toBeNull();
  });

  it("keeps its canvases and its session when the code is wrong", async () => {
    await guestWithCanvas();
    await user.click(button("Save to an account…"));
    await enterCode(TAKEN, WRONG_CODE);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(await userId()).toBe("dev-user");
    await user.click(button("Back"));
    await user.click(button("Cancel"));
    expect(screen.getByText("Trip")).toBeTruthy();
  });

  it("sends no code while a change can't be saved", async () => {
    await guestWithCanvas();
    const failed = { data: null, error: { message: "fetch failed" }, status: 503 };
    const offline: unknown = new Proxy({}, { get: (_, k) => (k === "then" ? (ok: (r: unknown) => unknown) => Promise.resolve(failed).then(ok) : () => offline) });
    client.from = (() => offline) as typeof client.from;
    await user.click(screen.getByTitle("Tiles"));
    await user.click(screen.getByTitle("Rows"));
    await user.click(button("Save to an account…"));
    await user.type(screen.getByRole("textbox", { name: "Email" }), `${TAKEN}{Enter}`);
    expect((await screen.findByRole("alert")).textContent).toBe("Some changes haven't been saved yet. Check your connection, then try again.");
    expect(localStorage.getItem(TICKET)).toBeNull();
  });
});

describe("a claim that got no answer", () => {
  it("shows the failure screen and keeps the ticket, and the next load finishes it", async () => {
    await guestWithCanvas();
    await user.click(button("Save to an account…"));
    await enterCode(TAKEN);
    await waitFor(() => expect(reloadAsNewUser).toHaveBeenCalledOnce());

    cleanup();
    client = devClient();
    client.rpc = (async () => ({ data: null, error: { message: "fetch failed" }, status: 503 })) as unknown as typeof client.rpc;
    render(<App />);
    expect(await screen.findByText("Thought Map couldn't reach your canvases. Reload to try again.")).toBeTruthy();
    expect(localStorage.getItem(TICKET)).not.toBeNull();

    load();
    expect(await screen.findByText("Trip")).toBeTruthy();
    expect(localStorage.getItem(TICKET)).toBeNull();
  });
});

describe("another tab", () => {
  it("that saves the guest updates this one in place", async () => {
    await guestWithCanvas();
    await user.click(button("Save to an account…"));
    const other = devClient();
    await other.auth.verifyOtp({ email: "mei@example.com", token: "123456", type: "email_change" });
    expect(await screen.findByText("Saved to mei@example.com")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(reloadAsNewUser).not.toHaveBeenCalled();
  });

  it("that signs in to another account reloads this one, once", async () => {
    await guestWithCanvas();
    const other = devClient();
    await other.auth.verifyOtp({ email: TAKEN, token: "123456", type: "email" });
    await waitFor(() => expect(reloadAsNewUser).toHaveBeenCalledOnce());
    // The auth client tells a tab about its session again whenever it comes to the front.
    await other.auth.setSession({ access_token: (await other.auth.getSession()).data.session!.access_token, refresh_token: "" });
    await new Promise((r) => setTimeout(r, 20));
    expect(reloadAsNewUser).toHaveBeenCalledOnce();
  });
});

describe("a browser without a session", () => {
  it("shows the sign-in screen once it has had an account", async () => {
    await client.auth.verifyOtp({ email: TAKEN, token: "123456", type: "email" });
    await newCanvas("Trip");
    load();
    await screen.findByText("Trip");
    await user.click(screen.getByTitle("Account"));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(await screen.findByText("Signed out")).toBeTruthy();

    load();
    expect(await screen.findByRole("dialog", { name: "Sign in" })).toBeTruthy();
    expect(await userId()).toBeUndefined();
    await enterCode(TAKEN);
    await waitFor(() => expect(reloadAsNewUser).toHaveBeenCalledOnce());
    load();
    expect(await screen.findByText("Trip")).toBeTruthy();
  });

  it("shows the sign-in screen while it holds a guest's ticket", async () => {
    localStorage.setItem(TICKET, JSON.stringify({ guest: "dev-user", secret: "ticket-of-dev-user", email: TAKEN }));
    load();
    expect(await screen.findByRole("dialog", { name: "Sign in" })).toBeTruthy();
  });

  it("shows the sign-in screen in the Mac app", async () => {
    (window as { webkit?: unknown }).webkit = { messageHandlers: { ideator: {} } };
    load();
    expect(await screen.findByRole("dialog", { name: "Sign in" })).toBeTruthy();
  });

  it("makes no guest when the server can't say whether the session is good", async () => {
    client.auth.getSession = (async () => ({ data: { session: null }, error: { name: "AuthRetryableFetchError", message: "fetch failed", status: 0 } })) as unknown as typeof client.auth.getSession;
    render(<App />);
    expect(await screen.findByText("Thought Map couldn't reach your canvases. Reload to try again.")).toBeTruthy();
    expect(localStorage.length).toBe(0);
  });
});

describe("an emailed link", () => {
  it("signs in a browser that has no canvases of its own", async () => {
    localStorage.setItem("thought-map-had-account", "true");
    load(linkFor("account-taken", TAKEN));
    expect(await screen.findByText(`Signed in as ${TAKEN}`)).toBeTruthy();
    expect(window.location.hash).toBe("");
  });

  it("for the address a guest asked a code for brings its canvases along", async () => {
    await guestWithCanvas();
    await user.click(button("Save to an account…"));
    await user.type(await screen.findByRole("textbox", { name: "Email" }), `${TAKEN}{Enter}`);
    await screen.findByRole("textbox", { name: "Code" });
    load(linkFor("account-taken", TAKEN));
    expect(await screen.findByText(`Signed in as ${TAKEN}`)).toBeTruthy();
    expect(screen.getByText("Trip")).toBeTruthy();
  });

  it("for any other account is not followed in a guest's browser", async () => {
    await guestWithCanvas();
    load(linkFor("account-taken", TAKEN));
    expect(await screen.findByText(`You opened a sign-in link for ${TAKEN}. Send a code from here instead, so the canvases in this browser come along.`)).toBeTruthy();
    expect(screen.getByText("Trip")).toBeTruthy();
    expect(await userId()).toBe("dev-user");
  });

  it("that is dead says so and changes nothing", async () => {
    await guestWithCanvas();
    load("#error=access_denied&error_code=otp_expired");
    expect(await screen.findByText("That link has expired or was already used.")).toBeTruthy();
    expect(screen.getByText("Trip")).toBeTruthy();
    expect(window.location.hash).toBe("");
  });
});
