import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Checked, Sent } from "@/lib/auth";
import { AccountDialog, type Ask } from "./AccountDialog";
import { SignIn } from "./SignIn";

afterEach(() => {
  cleanup();
  delete (window as { webkit?: unknown }).webkit;
});

const steps = () => ({
  send: vi.fn(async (): Promise<Sent> => ({ ok: true, how: "email" })),
  check: vi.fn(async (): Promise<Checked> => "ok"),
});

function signIn(continueWithGoogle: (() => void) | null = null) {
  const s = steps();
  render(<SignIn {...s} continueWithGoogle={continueWithGoogle} />);
  return { ...s, user: userEvent.setup() };
}

const email = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Email" });
const code = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Code" });
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const buttons = () => screen.getAllByRole("button").map((b) => b.textContent);

/** At the code step, for mei@example.com. */
async function sent(continueWithGoogle: (() => void) | null = null) {
  const s = signIn(continueWithGoogle);
  await s.user.type(email(), "mei@example.com{Enter}");
  await screen.findByRole("textbox", { name: "Code" });
  return s;
}

it("shows the brand and the email step, with the field focused and no way around it", () => {
  signIn();
  expect(screen.getByText("Thought Map")).toBeTruthy();
  expect(screen.getByText("Sign in")).toBeTruthy();
  expect(document.activeElement).toBe(email());
  expect(buttons()).toEqual(["Send code"]);
});

it("Continue with Google shows only when it is on", async () => {
  const google = vi.fn();
  const { user } = signIn(google);
  await user.click(button("Continue with Google"));
  expect(google).toHaveBeenCalledOnce();
});

it("keeps Send code inert until the field holds an @", async () => {
  const { user, send } = signIn();
  expect(button("Send code").disabled).toBe(true);
  await user.type(email(), "mei{Enter}");
  expect(send).not.toHaveBeenCalled();
  await user.type(email(), "@example.com");
  expect(button("Send code").disabled).toBe(false);
});

it("Enter sends to the trimmed address and asks for the code, and Back keeps the address", async () => {
  const { user, send } = signIn();
  await user.type(email(), "  mei@example.com {Enter}");
  expect(send).toHaveBeenCalledWith("mei@example.com");
  expect(await screen.findByText("We sent an email to mei@example.com. Open its link in this browser, or enter its code here.")).toBeTruthy();
  expect(document.activeElement).toBe(code());
  expect(code().autocomplete).toBe("one-time-code");
  expect(code().inputMode).toBe("numeric");
  expect(buttons()).toEqual(["Back", "Send again", "Continue"]);

  await user.click(button("Back"));
  expect(email().value).toBe("mei@example.com");
});

describe("the email's link, pasted", () => {
  const link = "https://project.supabase.co/auth/v1/verify?token=5f3a&type=magiclink&redirect_to=https://thought-map.test";

  it("signs in inside the Mac app, where no link opens", async () => {
    (window as { webkit?: unknown }).webkit = { messageHandlers: { ideator: {} } };
    const { user, check } = await sent();
    expect(screen.getByText("We sent an email to mei@example.com. Enter its code, or copy its link and paste it here.")).toBeTruthy();
    await user.click(code());
    await user.paste(` ${link}\n`);
    await user.keyboard("{Enter}");
    expect(check).toHaveBeenCalledWith("mei@example.com", { token_hash: "5f3a" }, "email");
  });

  it("is not taken when it holds no token", async () => {
    (window as { webkit?: unknown }).webkit = { messageHandlers: { ideator: {} } };
    const { user } = await sent();
    await user.click(code());
    await user.paste("https://example.com/");
    expect(button("Continue").disabled).toBe(true);
  });

  it("is not taken in a browser, which opens it and keeps a guest's canvases (ACCT-038)", async () => {
    const { user } = await sent();
    await user.click(code());
    await user.paste(link);
    expect(button("Continue").disabled).toBe(true);
  });
});

it.each([
  ["later", "Couldn't send the code — try again in a minute."],
  ["address", "Couldn't send a code to that address. Check it for typos."],
  ["unsaved", "Some changes haven't been saved yet. Check your connection, then try again."],
] as const)("a send that failed (%s) says so and keeps the address", async (why, text) => {
  const { user, send } = signIn();
  send.mockResolvedValue({ ok: false, why });
  await user.type(email(), "mei@example.com{Enter}");
  expect((await screen.findByRole("alert")).textContent).toBe(text);
  expect(email().value).toBe("mei@example.com");
  expect(button("Send code").disabled).toBe(false);
});

it.each(["123456", "12345678", " 1234 5678 ", "1234567890"])("takes %j as a code, without its spaces", async (typed) => {
  const { user, check } = await sent();
  await user.type(code(), `${typed}{Enter}`);
  expect(check).toHaveBeenCalledWith("mei@example.com", { token: typed.replaceAll(" ", "") }, "email");
});

it.each(["12345", "12345678901", "12ab56"])("does not take %j for a code", async (typed) => {
  const { user, check } = await sent();
  await user.type(code(), `${typed}{Enter}`);
  expect(button("Continue").disabled).toBe(true);
  expect(check).not.toHaveBeenCalled();
});

it("a wrong code says so and can be corrected", async () => {
  const { user, check } = await sent();
  check.mockResolvedValueOnce("wrong");
  await user.type(code(), "111111{Enter}");
  expect((await screen.findByRole("alert")).textContent).toBe("That code didn't work. Check the newest email, or send another.");
  expect(code().value).toBe("111111");
  await user.clear(code());
  await user.type(code(), "222222");
  await user.click(button("Continue"));
  expect(check).toHaveBeenLastCalledWith("mei@example.com", { token: "222222" }, "email");
});

it("a code nobody could check says so and stays in the field", async () => {
  const { user, check } = await sent();
  check.mockResolvedValue("unreachable");
  await user.type(code(), "111111{Enter}");
  expect((await screen.findByRole("alert")).textContent).toBe("Couldn't check the code — try again in a minute.");
  expect(code().value).toBe("111111");
});

it("Send again sends another code to the same address and empties the field", async () => {
  const { user, send, check } = await sent();
  // The address became an account's between the two sends, so this code is checked another way.
  send.mockResolvedValue({ ok: true, how: "email_change" });
  await user.type(code(), "111");
  await user.click(button("Send again"));
  expect((await screen.findByRole("status")).textContent).toBe("Sent another code. Only the newest one works.");
  expect(send).toHaveBeenLastCalledWith("mei@example.com");
  expect(code().value).toBe("");
  await user.type(code(), "222222{Enter}");
  expect(check).toHaveBeenCalledWith("mei@example.com", { token: "222222" }, "email_change");
});

it("a Send again that failed keeps the code that was sent before", async () => {
  const { user, send, check } = await sent();
  send.mockResolvedValue({ ok: false, why: "later" });
  await user.type(code(), "111111");
  await user.click(button("Send again"));
  expect((await screen.findByRole("alert")).textContent).toBe("Couldn't send the code — try again in a minute.");
  await user.click(button("Continue"));
  expect(check).toHaveBeenCalledWith("mei@example.com", { token: "111111" }, "email");
});

describe("a guest's dialog", () => {
  function open(ask: Ask) {
    const s = steps();
    const close = vi.fn();
    render(<AccountDialog ask={ask} close={close} {...s} />);
    return { ...s, close, user: userEvent.setup() };
  }

  it("says where the canvases are and what happens to them", () => {
    open({ kind: "save" });
    expect(screen.getByRole("dialog", { name: "Save to an account" })).toBeTruthy();
    expect(
      screen.getByText(
        "Your canvases are only in this browser. Add your email to open them anywhere and keep them safe. If that address already has an account, they join it.",
      ),
    ).toBeTruthy();
    expect(buttons()).toEqual(["Cancel", "Send code"]);
  });

  it("starts from the address of the link it was opened for", () => {
    open({ kind: "link", address: "mei@example.com" });
    expect(email().value).toBe("mei@example.com");
  });

  it("Cancel, Escape and a press outside close it", async () => {
    const { user, close } = open({ kind: "signIn" });
    await user.click(button("Cancel"));
    await user.type(email(), "{Escape}");
    await user.click(screen.getByRole("dialog").parentElement!);
    expect(close).toHaveBeenCalledTimes(3);
    await user.click(screen.getByText("Sign in"));
    expect(close).toHaveBeenCalledTimes(3);
  });
});
