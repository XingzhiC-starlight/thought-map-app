import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { SignIn } from "./SignIn";

afterEach(cleanup);

function setup(ok = true) {
  const sendLink = vi.fn(async () => ({ ok }));
  const continueWithGoogle = vi.fn();
  render(<SignIn sendLink={sendLink} continueWithGoogle={continueWithGoogle} />);
  return { sendLink, continueWithGoogle, user: userEvent.setup() };
}

const field = () => screen.getByRole("textbox", { name: "Email" });
const sendButton = () => screen.getByRole("button", { name: "Send sign-in link" });

it("shows the brand, the copy and both ways in, with the email field focused", () => {
  setup();
  expect(screen.getByText("Thought Map")).toBeTruthy();
  expect(screen.getByText("Map the questions. Compile the answers.")).toBeTruthy();
  expect(screen.getByText("Sign in")).toBeTruthy();
  expect(
    screen.getByText("Your canvases live in your account and open on every device signed into it."),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
  expect(document.activeElement).toBe(field());
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
});

it("keeps Send sign-in link inert until the field holds an @", async () => {
  const { user, sendLink } = setup();
  expect((sendButton() as HTMLButtonElement).disabled).toBe(true);
  await user.type(field(), "mei{Enter}");
  expect(sendLink).not.toHaveBeenCalled();
  await user.type(field(), "@example.com");
  expect((sendButton() as HTMLButtonElement).disabled).toBe(false);
});

it("Enter sends the trimmed address and the sent state offers only Back, which keeps the address", async () => {
  const { user, sendLink } = setup();
  await user.type(field(), "  mei@example.com {Enter}");
  expect(sendLink).toHaveBeenCalledWith("mei@example.com");
  expect(
    await screen.findByText("A sign-in link is on its way to mei@example.com. Open it in this browser."),
  ).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Back"]);

  await user.click(screen.getByRole("button", { name: "Back" }));
  expect((field() as HTMLInputElement).value).toBe("mei@example.com");
});

it("a refused send adds the note and keeps the form", async () => {
  const { user } = setup(false);
  await user.type(field(), "mei@example.com");
  await user.click(sendButton());
  expect(await screen.findByText("Couldn't send the link — try again in a minute.")).toBeTruthy();
  expect(field()).toBeTruthy();
});

it("Continue with Google hands off to the Google sign-in", async () => {
  const { user, continueWithGoogle } = setup();
  await user.click(screen.getByRole("button", { name: "Continue with Google" }));
  expect(continueWithGoogle).toHaveBeenCalledOnce();
});
