import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { DesktopFiles, OrionDesktop } from "./desktop";
import { deleteJSON, loadJSON, saveJSON } from "./opfs-storage";
import { clearAllProblems, getProblems } from "./storage-status";

// The desktop app keeps data as files through the bridge in electron/preload.cjs.

function fakeDisk(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  const calls = { writes: 0, setAside: [] as string[] };
  let failWrites = false;
  const api: DesktopFiles = {
    async read(name) {
      const text = files.get(name);
      return text === undefined ? { status: "missing" } : { status: "ok", text };
    },
    async write(name, text) {
      if (failWrites) throw new Error("disk full");
      calls.writes++;
      files.set(name, text);
    },
    async remove(name) {
      files.delete(name);
    },
    async setAside(name, text) {
      const savedAs = `${name}.damaged-test.json`;
      calls.setAside.push(savedAs);
      files.set(savedAs.slice(0, -5), text);
      return { savedAs };
    },
  };
  return { api, files, calls, failNextWrites: (fail: boolean) => (failWrites = fail) };
}

function install(api: DesktopFiles) {
  window.orionDesktop = { files: api } as unknown as OrionDesktop;
}

/** A tiny in-memory OPFS, for the "older data" case. */
function installOpfs(initial: Record<string, string>) {
  const files = new Map(Object.entries(initial));
  const dir = {
    async getFileHandle(name: string, options?: { create?: boolean }) {
      if (!files.has(name)) {
        if (!options?.create) throw Object.assign(new Error("nf"), { name: "NotFoundError" });
        files.set(name, "");
      }
      return {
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
              buf += data;
            },
            async close() {
              files.set(name, buf);
            },
          };
        },
      };
    },
    async removeEntry(name: string) {
      files.delete(name);
    },
  };
  Object.defineProperty(navigator, "storage", {
    configurable: true,
    value: { getDirectory: async () => ({ getDirectoryHandle: async () => dir }) },
  });
  return files;
}

describe("opfs-storage in the desktop app", () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearAllProblems();
    // @ts-expect-error — navigator.storage is read-only in JSDOM.
    delete navigator.storage;
  });
  afterEach(() => {
    delete window.orionDesktop;
  });

  it("saves to a file and loads it back", async () => {
    const disk = fakeDisk();
    install(disk.api);
    await saveJSON("user-songs", [{ id: "a" }]);
    expect(disk.files.get("user-songs")).toBe('[{"id":"a"}]');
    expect(await loadJSON("user-songs", [])).toEqual([{ id: "a" }]);
    expect(window.localStorage.length).toBe(0);
  });

  it("returns the fallback when no file exists", async () => {
    install(fakeDisk().api);
    expect(await loadJSON("service-plan", ["default"])).toEqual(["default"]);
  });

  it("deletes the file", async () => {
    const disk = fakeDisk({ plan: "[1]" });
    install(disk.api);
    await deleteJSON("plan");
    expect(disk.files.has("plan")).toBe(false);
  });

  it("brings over data saved earlier in browser storage, once", async () => {
    const opfs = installOpfs({ "user-songs.json": '[{"id":"old"}]' });
    const disk = fakeDisk();
    install(disk.api);
    expect(await loadJSON("user-songs", [])).toEqual([{ id: "old" }]);
    expect(disk.files.get("user-songs")).toBe('[{"id":"old"}]');
    expect(opfs.has("user-songs.json")).toBe(false);
    // Deleted on purpose later: the old copy must not come back.
    await deleteJSON("user-songs");
    expect(await loadJSON("user-songs", [])).toEqual([]);
  });

  it("keeps a damaged file aside and reports it", async () => {
    const disk = fakeDisk({ "user-songs": "{not json" });
    install(disk.api);
    expect(await loadJSON("user-songs", [])).toEqual([]);
    expect(disk.calls.setAside).toHaveLength(1);
    const [problem] = getProblems();
    expect(problem?.kind).toBe("corrupt");
    expect(problem?.savedAs).toBe(disk.calls.setAside[0]);
  });

  it("never overwrites a file it could not read", async () => {
    const disk = fakeDisk();
    disk.api.read = async () => ({ status: "error", message: "locked" });
    install(disk.api);
    expect(await loadJSON("locked-songs", [])).toEqual([]);
    await saveJSON("locked-songs", [{ id: "new" }]);
    expect(disk.calls.writes).toBe(0);
    expect(getProblems()[0]?.kind).toBe("unreadable");
  });

  it("keeps changes in localStorage when the disk write fails", async () => {
    const disk = fakeDisk();
    install(disk.api);
    disk.failNextWrites(true);
    await saveJSON("user-songs", [{ id: "x" }]);
    expect(await loadJSON("user-songs", [])).toEqual([{ id: "x" }]);
    disk.failNextWrites(false);
    await saveJSON("user-songs", [{ id: "y" }]);
    expect(disk.files.get("user-songs")).toBe('[{"id":"y"}]');
    expect(window.localStorage.length).toBe(0);
  });
});
