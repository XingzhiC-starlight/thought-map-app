import { setAppearance, useAppearance, type Appearance } from "@/lib/theme";

const OPTIONS: { value: Appearance; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** The appearance switch, in the account menu and Map settings. */
export function ThemeSwitch() {
  const a = useAppearance();
  return (
    <div className="theme-switch" role="radiogroup" aria-label="Appearance">
      {OPTIONS.map((o) => (
        <button key={o.value} role="radio" aria-checked={a === o.value} className={a === o.value ? "active" : undefined} onClick={() => setAppearance(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
