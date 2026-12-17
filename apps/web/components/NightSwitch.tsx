import { setTheme, useTheme } from "@/lib/theme";

/** SYS-007, CWS-045, CCOL-005: flips this browser between day and night. */
export function NightSwitch({ className }: { className: string }) {
  const night = useTheme() === "night";
  return (
    <button className={className} title={night ? "Day mode" : "Night mode"} onPointerDown={(e) => e.stopPropagation()} onClick={() => setTheme(night ? "day" : "night")}>
      <svg width="14" height="14" viewBox="0 0 18 18" aria-hidden="true">
        {night ? (
          <>
            <circle cx="9" cy="9" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M9 1.6 V3.4 M9 14.6 V16.4 M1.6 9 H3.4 M14.6 9 H16.4 M3.8 3.8 L5 5 M13 13 L14.2 14.2 M3.8 14.2 L5 13 M13 5 L14.2 3.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </>
        ) : (
          <path d="M14.4 10.4 A6 6 0 1 1 7.6 3.6 A5 5 0 0 0 14.4 10.4 Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        )}
      </svg>
    </button>
  );
}
