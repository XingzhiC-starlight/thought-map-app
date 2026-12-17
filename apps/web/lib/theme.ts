import { useSyncExternalStore } from "react";

// SYS-007: day or night, kept per browser. The html element's data-theme carries the choice and
// globals.css does the rest.

export type Theme = "day" | "night";

const KEY = "thought-map-theme";
const listeners = new Set<() => void>();
let current: Theme = "day";

function apply() {
  document.documentElement.dataset.theme = current;
}

/** Reads the stored choice and applies it; call once before the first render. */
export function loadTheme() {
  try {
    current = localStorage.getItem(KEY) === "night" ? "night" : "day";
  } catch {
    current = "day";
  }
  apply();
}

export function setTheme(t: Theme) {
  current = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  apply();
  for (const l of listeners) l();
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
