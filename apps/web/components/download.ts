// One way out for every file the app makes. The Mac app shows this page in a web view, so a download is
// a plain link click on a Blob and nothing else.

/** PRES-062: a name a file system can hold. */
export function fileBase(name: string): string {
  return (name.trim() || "Untitled canvas").replace(/[/\\:*?"<>|]/g, "-");
}

/** NEW-87: `Trip plan 2026-12-22.md`, by the person's own date. */
export function datedFile(name: string, now: Date, extension: string): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${fileBase(name)} ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.${extension}`;
}

export function saveFile(blob: Blob, file: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
