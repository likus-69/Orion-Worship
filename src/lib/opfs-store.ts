// OPFS-backed external store factory.
//
// The three persistence hooks (useServicePlan, useSongLibrary, useMediaLibrary)
// all need the same shape: an async-loaded cache backed by OPFS (with a
// localStorage fallback), a Set of listeners for useSyncExternalStore, a
// storage-event listener for cross-tab sync, and a hydration flag.
//
// This module factors that pattern out into a single `createOPFSStore<T>()`
// factory plus a `useOPFSStoreValue()` React hook, so each hook shrinks to
// just its domain-specific merge / mutation logic.
//
// See src/lib/opfs-storage.ts for the underlying load/save primitives.

import * as React from "react";

import { loadJSON, saveJSON } from "./opfs-storage";

type Listener = () => void;

export interface OPFSStoreOptions<T> {
  /** Storage key name passed to loadJSON / saveJSON. */
  name: string;
  /**
   * The localStorage key used by the fallback path, e.g.
   * "orion-worship:user-songs:v1". Used to filter storage events so only
   * relevant cross-tab writes trigger a reload.
   */
  storageEventKey: string;
  /**
   * Value returned before OPFS has hydrated (and on the server). For
   * user-data stores this is typically `[]`; for the service-plan store it
   * is the seed plan so SSR and first-paint match.
   */
  fallback: T;
}

export interface OPFSStore<T> {
  /** Subscribe to changes — pass to useSyncExternalStore. */
  subscribe: (listener: Listener) => () => void;
  /** Synchronous snapshot of the current cache, or `fallback` if unloaded. */
  getSnapshot: () => T;
  /** SSR snapshot — always `fallback` (see OPFSStoreOptions). */
  getServerSnapshot: () => T;
  /** Replace the current value, persist to OPFS, and notify listeners. */
  set: (next: T | ((prev: T) => T)) => void;
  /** True once the initial OPFS load has completed. */
  isHydrated: () => boolean;
  /** Promise that resolves with the loaded value on first call. */
  ensureLoaded: () => Promise<T>;
}

/**
 * Create a singleton OPFS-backed store. The store is created once at module
 * load and shared across every hook instance, so mutations are visible
 * instantly everywhere.
 */
export function createOPFSStore<T>(options: OPFSStoreOptions<T>): OPFSStore<T> {
  const { name, storageEventKey, fallback } = options;

  let cache: T | undefined;
  let loadPromise: Promise<T> | undefined;
  const listeners = new Set<Listener>();

  function ensureLoaded(): Promise<T> {
    if (loadPromise) return loadPromise;
    loadPromise = loadJSON<T>(name, fallback).then((value) => {
      cache = value;
      for (const listener of listeners) listener();
      return value;
    });
    return loadPromise;
  }

  function set(next: T | ((prev: T) => T)): void {
    const prev = cache ?? fallback;
    const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
    cache = resolved;
    void saveJSON(name, resolved);
    for (const listener of listeners) listener();
  }

  function subscribe(listener: Listener): () => void {
    listeners.add(listener);
    // Trigger async load on first subscription.
    void ensureLoaded();
    return () => listeners.delete(listener);
  }

  // Cross-tab sync: when another tab writes to localStorage (the fallback
  // path), reload from OPFS so both tabs converge on the same value. OPFS
  // writes from other tabs are picked up on the next read here.
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("storage", (event) => {
      if (event.key !== storageEventKey) return;
      void loadJSON<T>(name, fallback).then((value) => {
        cache = value;
        for (const listener of listeners) listener();
      });
    });
  }

  return {
    subscribe,
    getSnapshot: () => cache ?? fallback,
    getServerSnapshot: () => fallback,
    set,
    isHydrated: () => cache !== undefined,
    ensureLoaded,
  };
}

/**
 * React binding over an OPFSStore. Returns the current value plus a
 * `hydrated` flag that flips to true once the initial OPFS load completes.
 *
 * SSR-safe: returns `fallback` on the server, hydrates on the client.
 */
export function useOPFSStoreValue<T>(store: OPFSStore<T>): {
  value: T;
  hydrated: boolean;
} {
  const value = React.useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const [hydrated, setHydrated] = React.useState(store.isHydrated());

  React.useEffect(() => {
    if (hydrated) return;
    let active = true;
    store.ensureLoaded().then(() => {
      if (active) setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, [hydrated, store]);

  return { value, hydrated };
}
