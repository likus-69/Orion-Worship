import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// electron/data.cjs: the desktop app's file store and backups (no Electron needed).
interface Store {
  dir: string;
  backups: string;
  read(name: string): Promise<{ status: string; text?: string }>;
  write(name: string, text: string): Promise<void>;
  remove(name: string): Promise<void>;
  setAside(name: string, text: string): Promise<{ savedAs: string }>;
  list(): Promise<string[]>;
  dailySnapshot(): Promise<string | null>;
  buildBackup(): Promise<{ format: string; files: Record<string, string> }>;
  restore(files: Record<string, string>): Promise<{ safety: string | null }>;
}
const { createStore, parseBackup } = createRequire(import.meta.url)("../../electron/data.cjs") as {
  createStore(root: string): Store;
  parseBackup(text: string): { files: Record<string, string>; createdAt: string | null };
};

let root: string;
let store: Store;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "orion-data-"));
  store = createStore(root);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("file store", () => {
  it("writes, reads, lists and removes", async () => {
    expect(await store.read("user-songs")).toEqual({ status: "missing" });
    await store.write("user-songs", "[1]");
    await store.write("service-plan", "[2]");
    expect(await store.read("user-songs")).toEqual({ status: "ok", text: "[1]" });
    expect(await store.list()).toEqual(["service-plan", "user-songs"]);
    await store.remove("user-songs");
    expect(await store.read("user-songs")).toEqual({ status: "missing" });
  });

  it("leaves no temporary files and keeps the last write when writes overlap", async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => store.write("plan", `[${i}]`)));
    expect((await store.read("plan")).text).toBe("[19]");
    expect(await readdir(store.dir)).toEqual(["plan.json"]);
  });

  it("refuses names that could leave the data folder", async () => {
    for (const bad of ["../x", "a/b", "a\\b", "", ".hidden", "x..y"]) {
      await expect(store.write(bad, "[]")).rejects.toThrow();
      await expect(Promise.resolve().then(() => store.read(bad))).rejects.toThrow();
    }
  });

  it("keeps damaged files aside and out of the list", async () => {
    await store.write("user-songs", "[]");
    const { savedAs } = await store.setAside("user-songs", "{broken");
    expect(await readFile(path.join(store.dir, savedAs), "utf8")).toBe("{broken");
    expect(await store.list()).toEqual(["user-songs"]);
  });
});

describe("backups", () => {
  it("round-trips through a backup file", async () => {
    await store.write("user-songs", '[{"id":"a"}]');
    await store.write("service-plan", "[]");
    const text = JSON.stringify(await store.buildBackup());
    await store.write("user-songs", "[]");
    await store.write("extra", "{}");

    const { files } = parseBackup(text);
    const { safety } = await store.restore(files);

    expect(await store.list()).toEqual(["service-plan", "user-songs"]);
    expect((await store.read("user-songs")).text).toBe('[{"id":"a"}]');
    // What was there before the restore is kept.
    expect(safety).not.toBeNull();
    expect(await readFile(path.join(safety!, "user-songs.json"), "utf8")).toBe("[]");
    expect(await readFile(path.join(safety!, "extra.json"), "utf8")).toBe("{}");
  });

  it("makes one automatic copy a day", async () => {
    expect(await store.dailySnapshot()).toBeNull(); // nothing to copy yet
    await store.write("user-songs", "[]");
    const first = await store.dailySnapshot();
    expect(first).not.toBeNull();
    expect(await store.dailySnapshot()).toBeNull();
  });

  const valid = (files: unknown) =>
    JSON.stringify({ format: "orion-worship-backup", version: 1, files });

  it("accepts a good backup", () => {
    expect(parseBackup(valid({ a: "[]" })).files).toEqual({ a: "[]" });
  });

  it.each([
    ["not json", "nope", /not an Orion Worship backup/],
    ["another kind of file", JSON.stringify({ songs: [] }), /not an Orion Worship backup/],
    [
      "a newer version",
      JSON.stringify({ format: "orion-worship-backup", version: 2, files: {} }),
      /different version/,
    ],
    ["no files", valid({}), /no data/],
    ["a bad name", valid({ "../evil": "[]" }), /unexpected entry/],
    ["a damaged copy", valid({ "x.damaged-1": "[]" }), /unexpected entry/],
    ["a damaged file", valid({ a: "{oops" }), /is damaged/],
    ["non-text content", valid({ a: [1] }), /not readable/],
  ])("rejects %s", (_label, text, message) => {
    expect(() => parseBackup(text)).toThrow(message);
  });

  it("does not touch the data when a backup is rejected", async () => {
    await store.write("user-songs", "[1]");
    expect(() => parseBackup(valid({ a: "{oops" }))).toThrow();
    expect((await store.read("user-songs")).text).toBe("[1]");
    await writeFile(path.join(root, "unrelated.txt"), "x");
  });
});
