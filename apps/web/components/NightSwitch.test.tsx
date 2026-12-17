import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { loadTheme } from "@/lib/theme";
import { NightSwitch } from "./NightSwitch";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it("starts in day and flips to night and back, keeping the choice in this browser", async () => {
  loadTheme();
  render(<NightSwitch className="icon-button" />);
  const user = userEvent.setup();
  expect(document.documentElement.dataset.theme).toBe("day");
  await user.click(screen.getByRole("button", { name: "Night mode" }));
  expect(document.documentElement.dataset.theme).toBe("night");
  expect(localStorage.getItem("thought-map-theme")).toBe("night");
  await user.click(screen.getByRole("button", { name: "Day mode" }));
  expect(document.documentElement.dataset.theme).toBe("day");
  expect(localStorage.getItem("thought-map-theme")).toBe("day");
});

it("opens in the night a browser chose before", () => {
  localStorage.setItem("thought-map-theme", "night");
  loadTheme();
  expect(document.documentElement.dataset.theme).toBe("night");
});
