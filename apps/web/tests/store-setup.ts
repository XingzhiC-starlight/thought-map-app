// The `store` test project: lib/**/*.test.ts under node, with IndexedDB and Web Locks stood in.
import "fake-indexeddb/auto";
import { webLocks } from "./web-locks";

Object.defineProperty(globalThis, "navigator", {
  value: { ...globalThis.navigator, onLine: true, locks: webLocks() },
  configurable: true,
  writable: true,
});
