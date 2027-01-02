import { beforeEach, describe, expect, it, vi } from "vitest";

import { createOPFSStore } from "./opfs-store";

// Tests for the OPFS-backed external store factory.
//
// The factory is what the three persistence hooks (useServicePlan,
// useSongLibrary, useMediaLibrary) build on. We test the plain store API
// (subscribe / getSnapshot / set / isHydrated / ensureLoaded) directly,
// mocking the underlying opfs-storage module so no real OPFS is touched.

vi.mock("./opfs-storage", () => ({
  loadJSON: vi.fn(),
  saveJSON: vi.fn(),
  deleteJSON: vi.fn(),
}));

import { loadJSON, saveJSON } from "./opfs-storage";

const mockedLoadJSON = vi.mocked(loadJSON);
const mockedSaveJSON = vi.mocked(saveJSON);

describe("createOPFSStore", () => {
  beforeEach(() => {
    mockedLoadJSON.mockReset();
    mockedSaveJSON.mockReset();
  });

  it("returns the fallback before hydration completes", () => {
    // loadJSON is mocked but not yet resolved — getSnapshot returns fallback.
    mockedLoadJSON.mockResolvedValue([1, 2, 3]);

    const store = createOPFSStore<number[]>({
      name: "test-fallback",
      storageEventKey: "orion-worship:test:v1",
      fallback: [1, 2, 3],
    });
    expect(store.getSnapshot()).toEqual([1, 2, 3]);
    expect(store.getServerSnapshot()).toEqual([1, 2, 3]);
    expect(store.isHydrated()).toBe(false);
  });

  it("loads from OPFS on first subscription and flips hydrated", async () => {
    const persisted = [10, 20, 30];
    mockedLoadJSON.mockResolvedValue(persisted);

    const store = createOPFSStore<number[]>({
      name: "test-load",
      storageEventKey: "orion-worship:test:v1",
      fallback: [],
    });

    const listener = vi.fn();
    const unsub = store.subscribe(listener);

    await store.ensureLoaded();

    expect(store.getSnapshot()).toEqual([10, 20, 30]);
    expect(store.isHydrated()).toBe(true);
    // loadJSON should have been called with the right name + fallback.
    expect(mockedLoadJSON).toHaveBeenCalledWith("test-load", []);
    // The listener should have been called when the cache was populated.
    expect(listener).toHaveBeenCalled();
    unsub();
  });

  it("ensureLoaded() resolves with the current value, not the first loaded one", async () => {
    mockedLoadJSON.mockResolvedValue(["first"]);
    const store = createOPFSStore<string[]>({
      name: "test-current",
      storageEventKey: "orion-worship:test:v1",
      fallback: [],
    });
    expect(await store.ensureLoaded()).toEqual(["first"]);
    store.set(["second"]);
    expect(await store.ensureLoaded()).toEqual(["second"]);
    expect(mockedLoadJSON).toHaveBeenCalledTimes(1);
  });

  it("set() accepts a value, persists, and notifies listeners", async () => {
    mockedLoadJSON.mockResolvedValue([]);

    const store = createOPFSStore<string[]>({
      name: "test-set",
      storageEventKey: "orion-worship:test:v1",
      fallback: [],
    });

    const listener = vi.fn();
    const unsub = store.subscribe(listener);
    await store.ensureLoaded();
    listener.mockClear();

    store.set(["a", "b"]);

    expect(store.getSnapshot()).toEqual(["a", "b"]);
    expect(mockedSaveJSON).toHaveBeenCalledWith("test-set", ["a", "b"]);
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();
  });

  it("set() accepts an updater function", () => {
    mockedLoadJSON.mockResolvedValue([1, 2, 3]);

    const store = createOPFSStore<number[]>({
      name: "test-updater",
      storageEventKey: "orion-worship:test:v1",
      fallback: [1, 2, 3],
    });

    store.set((prev) => [...prev, 4]);
    expect(store.getSnapshot()).toEqual([1, 2, 3, 4]);
  });

  it("updater sees the current cache, or fallback when unhydrated", () => {
    mockedLoadJSON.mockResolvedValue([0]);

    const store = createOPFSStore<number[]>({
      name: "test-updater-fallback",
      storageEventKey: "orion-worship:test:v1",
      fallback: [0],
    });

    // Unhydrated: updater should see the fallback.
    store.set((prev) => [...prev, 1]);
    expect(store.getSnapshot()).toEqual([0, 1]);
  });

  it("subscribe returns an unsubscribe that removes the listener", () => {
    mockedLoadJSON.mockResolvedValue([]);

    const store = createOPFSStore<number[]>({
      name: "test-unsub",
      storageEventKey: "orion-worship:test:v1",
      fallback: [],
    });

    const listener = vi.fn();
    const unsub = store.subscribe(listener);
    store.set([1]);
    const callsAfterFirst = listener.mock.calls.length;
    unsub();
    store.set([2]);
    expect(listener.mock.calls.length).toBe(callsAfterFirst);
  });

  it("replays an early write on top of the saved value", async () => {
    mockedLoadJSON.mockResolvedValue([1, 2]);
    const store = createOPFSStore<number[]>({
      name: "test-early-write",
      storageEventKey: "orion-worship:test:v1",
      fallback: [],
    });

    store.set((prev) => [...prev, 3]);
    expect(mockedSaveJSON).not.toHaveBeenCalled();
    await store.ensureLoaded();

    expect(store.getSnapshot()).toEqual([1, 2, 3]);
    expect(mockedSaveJSON).toHaveBeenCalledWith("test-early-write", [1, 2, 3]);
  });

  it("sends changes to another window's store", async () => {
    mockedLoadJSON.mockResolvedValue(0);
    const options = { name: "test-sync", storageEventKey: "orion-worship:test:v1", fallback: 0 };
    const operator = createOPFSStore<number>(options);
    const present = createOPFSStore<number>(options);
    await Promise.all([operator.ensureLoaded(), present.ensureLoaded()]);

    operator.set(5);

    await vi.waitFor(() => expect(present.getSnapshot()).toBe(5));
  });

  it("set() with an updater chains off the value just set", () => {
    mockedLoadJSON.mockResolvedValue([]);

    const store = createOPFSStore<number[]>({
      name: "test-chain",
      storageEventKey: "orion-worship:test:v1",
      fallback: [],
    });

    store.set([1]);
    store.set((prev) => [...prev, 2]);
    store.set((prev) => [...prev, 3]);
    expect(store.getSnapshot()).toEqual([1, 2, 3]);
  });
});
