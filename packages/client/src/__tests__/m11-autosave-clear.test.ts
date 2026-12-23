import { afterEach, describe, expect, it, vi } from "vitest";
import { clearAutoSave } from "../storage/saveStorage.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("M11 auto-save clear", () => {
  it("reports success when no IndexedDB exists, so nothing can survive", async () => {
    expect(await clearAutoSave()).toBe(true);
  });

  it("reports failure when IndexedDB cannot be opened", async () => {
    vi.stubGlobal("indexedDB", {
      open: () => {
        const req: { error?: Error; onerror?: () => void } = { error: new Error("blocked") };
        queueMicrotask(() => req.onerror?.());
        return req;
      }
    });
    expect(await clearAutoSave()).toBe(false);
  });
});
