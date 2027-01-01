// Storage module.
//
// In the desktop app, every value is a real .json file in
// Documents\Orion Worship\data (see electron/data.cjs). In a plain browser
// (development) it uses the Origin Private File System (OPFS) instead, and
// falls back to localStorage when that is unavailable.
//
// Origin Private File System (OPFS) storage module.
//
// OPFS provides a persistent, private file system in the browser with a much
// larger quota than localStorage (~1GB vs ~5MB) and survives cache clears.
// Data is stored as real JSON files that can be backed up or moved between
// PCs by copying the browser profile.
//
// The module falls back to localStorage when OPFS is unavailable (older
// browsers, private browsing mode), so the app always works.
//
// All operations are async. Callers should use the `load`/`save` helpers and
// handle the Promise.

import { getDesktop, type DesktopFiles } from "./desktop";
import { clearProblem, reportProblem } from "./storage-status";

const OPFS_DIR = "orion-worship";

/** Names whose saved file couldn't be read. They are never written to, so the
 * unread data can't be overwritten. */
const blocked = new Set<string>();

type ReadResult<T> =
  | { status: "ok"; value: T }
  | { status: "missing" }
  | { status: "corrupt"; text: string }
  | { status: "unreadable" };

/** Check whether OPFS is available in the current environment. */
function hasOPFS(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.storage !== "undefined" &&
    typeof navigator.storage.getDirectory === "function"
  );
}

/** The desktop app's file store, when running inside it. */
function disk(): DesktopFiles | null {
  return getDesktop()?.files ?? null;
}

/** Whether there is a main place to keep data (desktop files or OPFS). */
function hasPrimary(): boolean {
  return disk() !== null || hasOPFS();
}

/** Check whether localStorage is available (fallback path). */
function hasLocalStorage(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
  } catch {
    return false;
  }
}

/**
 * Load a JSON value from storage. Returns `fallback` if nothing is saved.
 *
 * A damaged file is kept aside (never overwritten without a copy) and a file
 * that can't be read is protected from being overwritten. Both are reported
 * through `storage-status` for the app to show.
 */
export async function loadJSON<T>(name: string, fallback: T): Promise<T> {
  // A localStorage copy only exists when the last OPFS write failed (it is
  // removed after every successful one), so it is the newest data if present.
  if (hasLocalStorage()) {
    const local = readLocal(name, fallback);
    if (local.status === "ok") return local.value;
    if (local.status === "corrupt") await setAsideLocal(name, local.text);
  }
  if (hasPrimary()) {
    let result = await readPrimary(name, fallback);
    if (result.status === "unreadable") {
      // One retry: a read can fail briefly, for example while another window writes.
      await new Promise((resolve) => setTimeout(resolve, 150));
      result = await readPrimary(name, fallback);
    }
    switch (result.status) {
      case "ok":
        blocked.delete(name);
        clearProblem(`unreadable:${name}`);
        return result.value;
      case "corrupt":
        await setAsidePrimary(name, result.text);
        return fallback;
      case "unreadable":
        blocked.add(name);
        reportProblem({ kind: "unreadable", name });
        return fallback;
    }
  }
  return fallback;
}

/**
 * Save a JSON value to storage. Writes to OPFS when available, falling back
 * to localStorage. If neither works the problem is reported, so the operator
 * knows the changes exist only on screen. Never throws.
 */
export async function saveJSON<T>(name: string, value: T): Promise<void> {
  // The saved file couldn't be read; writing now would destroy it.
  if (blocked.has(name)) return;

  const canPrimary = hasPrimary();
  const canLocal = hasLocalStorage();
  if (canPrimary) {
    try {
      await savePrimary(name, value);
    } catch {
      // Saving to the main place failed — fall back to localStorage.
      return saveToLocal(name, value, canLocal);
    }
    if (canLocal) {
      try {
        window.localStorage.removeItem(storageKey(name));
      } catch {
        // ignore
      }
    }
    clearProblem(`save-failed:${name}`);
    return;
  }
  return saveToLocal(name, value, canLocal);
}

function saveToLocal<T>(name: string, value: T, canLocal: boolean): void {
  if (canLocal) {
    try {
      window.localStorage.setItem(storageKey(name), JSON.stringify(value));
      clearProblem(`save-failed:${name}`);
      return;
    } catch {
      // Quota exceeded or storage blocked — report below.
    }
  }
  // Nothing to report where there is no storage at all (server rendering).
  if (!canLocal && !hasPrimary()) return;
  reportProblem({ kind: "save-failed", name, retry: () => void saveJSON(name, value) });
}

/** Delete a stored value from both OPFS and localStorage. */
export async function deleteJSON(name: string): Promise<void> {
  if (hasPrimary()) {
    try {
      await deleteFromPrimary(name);
    } catch {
      // ignore
    }
  }
  if (hasLocalStorage()) {
    try {
      window.localStorage.removeItem(storageKey(name));
    } catch {
      // ignore
    }
  }
}

// ---------------------------------------------------------------------------
// Main storage: desktop files, or OPFS in a browser
// ---------------------------------------------------------------------------

async function readPrimary<T>(name: string, fallback: T): Promise<ReadResult<T>> {
  const files = disk();
  if (!files) return readOPFS(name, fallback);
  const result = await readDisk(files, name, fallback);
  if (result.status !== "missing" || !hasOPFS()) return result;
  // First start with file storage: bring over anything the app saved earlier
  // in its browser storage, then remove that copy so it can't come back later.
  const old = await readOPFS(name, fallback);
  if (old.status !== "ok") return { status: "missing" };
  try {
    await files.write(name, JSON.stringify(old.value));
    await deleteFromOPFS(name).catch(() => {});
  } catch {
    // Still usable now; the next save writes the file.
  }
  return old;
}

async function readDisk<T>(files: DesktopFiles, name: string, fallback: T): Promise<ReadResult<T>> {
  try {
    const result = await files.read(name);
    if (result.status === "ok") return parse(result.text, fallback);
    return result.status === "missing" ? { status: "missing" } : { status: "unreadable" };
  } catch {
    return { status: "unreadable" };
  }
}

async function savePrimary<T>(name: string, value: T): Promise<void> {
  const files = disk();
  if (files) return files.write(name, JSON.stringify(value));
  return saveToOPFS(name, value);
}

async function deleteFromPrimary(name: string): Promise<void> {
  const files = disk();
  if (files) return files.remove(name);
  return deleteFromOPFS(name);
}

async function setAsidePrimary(name: string, text: string): Promise<void> {
  const files = disk();
  if (!files) return setAsideOPFS(name, text);
  let savedAs: string | undefined;
  try {
    savedAs = (await files.setAside(name, text)).savedAs;
  } catch {
    savedAs = undefined;
  }
  reportProblem({ kind: "corrupt", name, rescueText: text, ...(savedAs ? { savedAs } : {}) });
}

// ---------------------------------------------------------------------------
// OPFS implementation
// ---------------------------------------------------------------------------

async function readOPFS<T>(name: string, fallback: T): Promise<ReadResult<T>> {
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(OPFS_DIR, { create: true });
    let handle: FileSystemFileHandle;
    try {
      handle = await dir.getFileHandle(fileName(name));
    } catch (err) {
      return isNotFound(err) ? { status: "missing" } : { status: "unreadable" };
    }
    const file = await handle.getFile();
    return parse(await file.text(), fallback);
  } catch {
    return { status: "unreadable" };
  }
}

async function saveToOPFS<T>(name: string, value: T): Promise<void> {
  await writeTextOPFS(fileName(name), JSON.stringify(value));
}

async function writeTextOPFS(file: string, text: string): Promise<void> {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(OPFS_DIR, { create: true });
  const fileHandle = await dir.getFileHandle(file, { create: true });
  const writable = await (
    fileHandle as FileSystemFileHandle & {
      createWritable: () => Promise<FileSystemWritableFileStream>;
    }
  ).createWritable();
  await writable.write(text);
  await writable.close();
}

function isNotFound(err: unknown): boolean {
  return (
    typeof err === "object" && err !== null && (err as { name?: string }).name === "NotFoundError"
  );
}

/** Keep a damaged file under a new name, so a later save can't destroy it. */
async function setAsideOPFS(name: string, text: string): Promise<void> {
  let savedAs: string | undefined;
  try {
    savedAs = `${name}.damaged-${stamp()}.json`;
    await writeTextOPFS(savedAs, text);
  } catch {
    savedAs = undefined;
  }
  reportProblem({ kind: "corrupt", name, rescueText: text, ...(savedAs ? { savedAs } : {}) });
}

async function deleteFromOPFS(name: string): Promise<void> {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(OPFS_DIR, { create: true });
  await dir.removeEntry(fileName(name));
}

// ---------------------------------------------------------------------------
// localStorage fallback implementation
// ---------------------------------------------------------------------------

function readLocal<T>(name: string, fallback: T): ReadResult<T> {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(storageKey(name));
  } catch {
    return { status: "missing" };
  }
  return raw === null ? { status: "missing" } : parse(raw, fallback);
}

async function setAsideLocal(name: string, text: string): Promise<void> {
  let savedAs: string | undefined;
  try {
    savedAs = `${storageKey(name)}:damaged-${stamp()}`;
    window.localStorage.setItem(savedAs, text);
    // Only once the copy exists, so the original is never lost.
    window.localStorage.removeItem(storageKey(name));
  } catch {
    savedAs = undefined;
  }
  reportProblem({ kind: "corrupt", name, rescueText: text, ...(savedAs ? { savedAs } : {}) });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Parse saved text. Empty text counts as nothing saved. */
function parse<T>(text: string, fallback: T): ReadResult<T> {
  if (text.trim() === "") return { status: "missing" };
  try {
    const value: unknown = JSON.parse(text);
    return hasSameShape(value, fallback)
      ? { status: "ok", value: value as T }
      : { status: "corrupt", text };
  } catch {
    return { status: "corrupt", text };
  }
}

/** Valid JSON of the wrong kind (an object where a list belongs) would crash the app. */
function hasSameShape(value: unknown, fallback: unknown): boolean {
  if (Array.isArray(fallback)) return Array.isArray(value);
  if (fallback !== null && typeof fallback === "object") {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  return typeof value === typeof fallback;
}

function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function fileName(name: string): string {
  return `${name}.json`;
}

function storageKey(name: string): string {
  return `orion-worship:${name}:v1`;
}
