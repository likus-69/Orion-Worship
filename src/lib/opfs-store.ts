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
  /** Loads the saved value if needed, then resolves with the current value. */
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
  let loaded = false;
  let loadPromise: Promise<void> | undefined;
  const listeners = new Set<Listener>();

  // Changes made before the initial load finished. They are replayed on top of
  // the persisted value so an early write can't wipe what's already saved.
  let pending: Array<T | ((prev: T) => T)> = [];
  // A newer value received from another window while we were still loading.
  let received: { value: T } | undefined;

  let saving = false;
  let queued: { value: T } | undefined;

  // OPFS writes don't fire `storage` events, so windows tell each other about
  // changes directly.
  const channel =
    typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel(`orion-worship:${name}`)
      : undefined;

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function apply(prev: T, next: T | ((prev: T) => T)): T {
    return typeof next === "function" ? (next as (p: T) => T)(prev) : next;
  }

  // One write at a time, so an older value can never finish after a newer one.
  function persist(value: T): void {
    if (saving) {
      queued = { value };
      return;
    }
    saving = true;
    void Promise.resolve(saveJSON(name, value)).finally(() => {
      saving = false;
      const next = queued;
      queued = undefined;
      if (next) persist(next.value);
    });
  }

  function publish(value: T): void {
    channel?.postMessage(value);
    persist(value);
  }

  function ensureLoaded(): Promise<T> {
    // Resolves with the value as it is *now*, not as it was when loading finished.
    loadPromise ??= load();
    return loadPromise.then(() => cache as T);
  }

  function load(): Promise<void> {
    return loadJSON<T>(name, fallback).then((stored) => {
      let value = received ? received.value : stored;
      for (const change of pending) value = apply(value, change);
      cache = value;
      loaded = true;
      if (pending.length > 0) publish(value);
      pending = [];
      notify();
    });
  }

  function set(next: T | ((prev: T) => T)): void {
    cache = apply(cache ?? fallback, next);
    if (loaded) {
      publish(cache);
    } else {
      pending.push(next);
      void ensureLoaded();
    }
    notify();
  }

  function subscribe(listener: Listener): () => void {
    listeners.add(listener);
    // Trigger async load on first subscription.
    void ensureLoaded();
    return () => listeners.delete(listener);
  }

  if (channel) {
    channel.onmessage = (event: MessageEvent<T>) => {
      cache = event.data;
      received = { value: event.data };
      notify();
    };
  } else if (typeof window !== "undefined" && window.addEventListener) {
    // Older browsers without BroadcastChannel: localStorage fallback path only.
    window.addEventListener("storage", (event) => {
      if (event.key !== storageEventKey) return;
      void loadJSON<T>(name, fallback).then((value) => {
        cache = value;
        notify();
      });
    });
  }

  return {
    subscribe,
    getSnapshot: () => cache ?? fallback,
    getServerSnapshot: () => fallback,
    set,
    isHydrated: () => loaded,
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
  // Remember which store finished loading, so switching to another store
  // reports "not hydrated" until that one has loaded too.
  const [loadedStore, setLoadedStore] = React.useState<OPFSStore<T> | null>(
    store.isHydrated() ? store : null,
  );
  const hydrated = loadedStore === store || store.isHydrated();

  React.useEffect(() => {
    if (hydrated) return;
    let active = true;
    store.ensureLoaded().then(() => {
      if (active) setLoadedStore(store);
    });
    return () => {
      active = false;
    };
  }, [hydrated, store]);

  return { value, hydrated };
}
