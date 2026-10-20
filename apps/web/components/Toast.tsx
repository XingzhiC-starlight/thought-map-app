"use client";

import { useCallback, useEffect, useState } from "react";

type ToastState = { text: string; key: number } | null;

// CDLG-032: one toast at a time for 2.6s; a new one replaces it and restarts the timer.
export function useToast() {
  const [state, setState] = useState<ToastState>(null);

  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(() => setState(null), 2600);
    return () => clearTimeout(timer);
  }, [state]);

  const show = useCallback((text: string) => setState({ text, key: Date.now() }), []);
  return { state, show };
}

export function Toast({ state }: { state: ToastState }) {
  if (!state) return null;
  return (
    <div className="toast" key={state.key} role="status">
      {state.text}
    </div>
  );
}
