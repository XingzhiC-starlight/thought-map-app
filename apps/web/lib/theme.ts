import { useSyncExternalStore } from "react";

// Appearance: follow the system, or pin light or dark. Kept per browser; the html element's
// data-theme carries a pinned choice and globals.css does the rest.

export type Appearance = "system" | "light" | "dark";

const KEY = "thought-map-appearance";
const listeners = new Set<() => void>();
let current: Appearance = "system";

function apply() {
  if (current === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", current);
}

/** Reads the stored choice and applies it; call once before the first render. */
export function loadAppearance() {
  try {
    const v = localStorage.getItem(KEY);
    current = v === "light" || v === "dark" ? v : "system";
  } catch {
    current = "system";
  }
  apply();
}

export function setAppearance(a: Appearance) {
  current = a;
  try {
    if (a === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, a);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  apply();
  for (const l of listeners) l();
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
