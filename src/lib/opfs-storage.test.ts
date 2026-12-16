import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deleteJSON, loadJSON, saveJSON } from "./opfs-storage";
import { clearAllProblems, getProblems } from "./storage-status";

// Tests for the OPFS storage module.
//
// These cover both the OPFS path (with a mocked navigator.storage.getDirectory)
// and the localStorage fallback. The module falls back to localStorage when
// OPFS is unavailable, so we test each path in isolation by controlling which
// APIs are present on the global.

type VoidAsync = () => Promise<void>;

// Minimal OPFS mock: an in-memory map of filename -> string content.
function makeOpfsMock() {
  const files = new Map<string, string>();

  const fileHandle = (name: string) => ({
    async getFile() {
      return {
        async text() {
          return files.get(name) ?? "";
        },
      };
    },
    async createWritable() {
      let buf = "";
      return {
        async write(data: string) {
          buf = String(data);
        },
        async close() {
          files.set(name, buf);
        },
      } as unknown as FileSystemWritableFileStream;
    },
  });

  const dirHandle = {
    async getFileHandle(name: string, _opts?: { create?: boolean }) {
      return fileHandle(name);
    },
    async removeEntry(name: string) {
      files.delete(name);
    },
  };

  const root = {
    async getDirectoryHandle(_name: string, _opts?: { create?: boolean }) {
      return dirHandle;
    },
  };

  return { files, root };
}

describe("opfs-storage", () => {
  beforeEach(() => {
    // Start each test with a clean localStorage and no OPFS.
    window.localStorage.clear();
    // @ts-expect-error — navigator.storage is read-only in JSDOM but we
    // need to swap it out per test.
    delete navigator.storage;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("localStorage fallback", () => {
    it("returns fallback when nothing is stored", async () => {
      const result = await loadJSON("missing", { a: 1 });
      expect(result).toEqual({ a: 1 });
    });

    it("round-trips a value through localStorage", async () => {
      await saveJSON("plan", { items: ["a", "b"] });
      const result = await loadJSON<{ items: string[] }>("plan", { items: [] });
      expect(result).toEqual({ items: ["a", "b"] });
    });

    it("writes under the namespaced key", async () => {
      await saveJSON("plan", { x: 1 });
      expect(window.localStorage.getItem("orion-worship:plan:v1")).toBe(JSON.stringify({ x: 1 }));
    });

    it("deletes from localStorage", async () => {
      await saveJSON("plan", { x: 1 });
      await deleteJSON("plan");
      expect(window.localStorage.getItem("orion-worship:plan:v1")).toBeNull();
    });

    it("returns fallback on malformed JSON", async () => {
      window.localStorage.setItem("orion-worship:plan:v1", "{not json");
      const result = await loadJSON("plan", { default: true });
      expect(result).toEqual({ default: true });
    });
  });

  describe("OPFS path", () => {
    let opfs: ReturnType<typeof makeOpfsMock>;

    beforeEach(() => {
      opfs = makeOpfsMock();
      Object.defineProperty(navigator, "storage", {
        value: { getDirectory: () => Promise.resolve(opfs.root) },
        configurable: true,
      });
    });

    it("round-trips a value through OPFS", async () => {
      await saveJSON("songs", [{ id: "s1", title: "Grace" }]);
      const result = await loadJSON<Array<{ id: string; title: string }>>("songs", []);
      expect(result).toEqual([{ id: "s1", title: "Grace" }]);
    });

    it("returns fallback when the OPFS file does not exist", async () => {
      const result = await loadJSON("never-written", "fallback");
      expect(result).toBe("fallback");
    });

    it("deletes from OPFS", async () => {
      await saveJSON("songs", [{ id: "s1" }]);
      await deleteJSON("songs");
      // After delete, load should return the fallback (file is gone).
      const result = await loadJSON("songs", []);
      expect(result).toEqual([]);
    });
  });

  describe("when OPFS cannot be written", () => {
    let opfs: ReturnType<typeof makeOpfsMock>;
    let writable = false;

    beforeEach(() => {
      opfs = makeOpfsMock();
      writable = false;
      const root = {
        async getDirectoryHandle() {
          const dir = await opfs.root.getDirectoryHandle("orion-worship");
          return {
            ...dir,
            async getFileHandle(name: string) {
              const handle = await dir.getFileHandle(name);
              // Some Safari versions have no createWritable.
              return writable ? handle : { getFile: handle.getFile };
            },
          };
        },
      };
      Object.defineProperty(navigator, "storage", {
        value: { getDirectory: () => Promise.resolve(root) },
        configurable: true,
      });
    });

    it("reads back what was saved to the localStorage fallback", async () => {
      await saveJSON("songs", ["kept"]);
      expect(await loadJSON("songs", [])).toEqual(["kept"]);
    });

    it("drops the fallback copy once OPFS writes work again", async () => {
      await saveJSON("songs", ["old"]);
      writable = true;
      await saveJSON("songs", ["new"]);
      expect(window.localStorage.getItem("orion-worship:songs:v1")).toBeNull();
      expect(await loadJSON("songs", [])).toEqual(["new"]);
    });
  });

  describe("SSR / no-storage environment", () => {
    it("returns fallback when neither OPFS nor localStorage is available", async () => {
      // Simulate an environment without localStorage by stubbing it to throw.
      const original = window.localStorage;
      // @ts-expect-error — intentionally break localStorage to hit the catch.
      window.localStorage = undefined;
      try {
        const result = await loadJSON("anything", { default: true });
        expect(result).toEqual({ default: true });
      } finally {
        window.localStorage = original;
      }
    });
  });
});

// satisfies the unused-import linter for the void-async helper
void (undefined as unknown as VoidAsync);

describe("opfs-storage problems", () => {
  let opfs: ReturnType<typeof makeOpfsMock>;

  beforeEach(() => {
    window.localStorage.clear();
    clearAllProblems();
    opfs = makeOpfsMock();
    Object.defineProperty(navigator, "storage", {
      value: { getDirectory: () => Promise.resolve(opfs.root) },
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    // @ts-expect-error — navigator.storage is read-only in JSDOM.
    delete navigator.storage;
  });

  const kinds = () => getProblems().map((p) => p.kind);

  it("keeps a damaged file aside, reports it, and loads the fallback", async () => {
    opfs.files.set("damaged-a.json", '{"items": [1,');
    expect(await loadJSON("damaged-a", { items: [] as number[] })).toEqual({ items: [] });

    const [problem] = getProblems();
    expect(problem?.kind).toBe("corrupt");
    expect(problem?.rescueText).toBe('{"items": [1,');
    const copy = [...opfs.files.keys()].find((k) => k.startsWith("damaged-a.damaged-"));
    expect(opfs.files.get(copy!)).toBe('{"items": [1,');
  });

  it("treats valid JSON of the wrong kind as damaged", async () => {
    opfs.files.set("damaged-b.json", '{"not":"a list"}');
    expect(await loadJSON<number[]>("damaged-b", [])).toEqual([]);
    expect(kinds()).toEqual(["corrupt"]);
  });

  it("does not report an empty file", async () => {
    expect(await loadJSON("never-saved", [] as number[])).toEqual([]);
    expect(kinds()).toEqual([]);
  });

  it("never overwrites a file it couldn't read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    Object.defineProperty(navigator, "storage", {
      value: { getDirectory: () => Promise.reject(new Error("locked")) },
      configurable: true,
    });
    expect(await loadJSON("locked-a", ["fallback"])).toEqual(["fallback"]);
    expect(kinds()).toEqual(["unreadable"]);

    await saveJSON("locked-a", ["new"]);
    expect(window.localStorage.getItem("orion-worship:locked-a:v1")).toBeNull();
    expect(opfs.files.has("locked-a.json")).toBe(false);
  });

  it("reports a save that fails everywhere, and clears it once a retry works", async () => {
    let works = false;
    const real = opfs.root;
    Object.defineProperty(navigator, "storage", {
      value: {
        getDirectory: () => (works ? Promise.resolve(real) : Promise.reject(new Error("full"))),
      },
      configurable: true,
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    await saveJSON("save-a", ["x"]);
    expect(kinds()).toEqual(["save-failed"]);

    works = true;
    getProblems()[0]!.retry!();
    await vi.waitFor(() => expect(kinds()).toEqual([]));
    expect(opfs.files.get("save-a.json")).toBe('["x"]');
  });

  it("does not report a save that only reached localStorage", async () => {
    Object.defineProperty(navigator, "storage", {
      value: { getDirectory: () => Promise.reject(new Error("no OPFS")) },
      configurable: true,
    });
    await saveJSON("save-b", ["x"]);
    expect(kinds()).toEqual([]);
    expect(window.localStorage.getItem("orion-worship:save-b:v1")).toBe('["x"]');
  });
});
