// Where Orion Worship keeps its data on disk, and how it is backed up.
//
//   <root>/data/      songs, service plan, media … one .json file each
//   <root>/backups/   safety copies made automatically (daily, and before a restore)
//
// This file has no Electron imports so it can be tested on its own.
const fsp = require("node:fs/promises");
const path = require("node:path");

const BACKUP_FORMAT = "orion-worship-backup";
const BACKUP_VERSION = 1;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
const DAILY_KEEP = 7;
const RESTORE_KEEP = 10;

function checkName(name) {
  if (typeof name !== "string" || !NAME.test(name) || name.includes("..")) {
    throw new Error("Invalid data name");
  }
}

const isDamaged = (name) => name.includes(".damaged-");
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");
const today = () => new Date().toISOString().slice(0, 10);

function createStore(root) {
  const dir = path.join(root, "data");
  const backups = path.join(root, "backups");
  const file = (name) => path.join(dir, `${name}.json`);
  // Writes to the same file run one after another, never interleaved.
  const queues = new Map();
  let counter = 0;

  function enqueue(name, task) {
    const run = (queues.get(name) ?? Promise.resolve()).catch(() => {}).then(task);
    queues.set(name, run);
    run
      .finally(() => {
        if (queues.get(name) === run) queues.delete(name);
      })
      .catch(() => {});
    return run;
  }

  async function read(name) {
    checkName(name);
    try {
      return { status: "ok", text: await fsp.readFile(file(name), "utf8") };
    } catch (error) {
      if (error && error.code === "ENOENT") return { status: "missing" };
      return { status: "error", message: String((error && error.message) || error) };
    }
  }

  async function write(name, text) {
    checkName(name);
    if (typeof text !== "string") throw new Error("Data must be text");
    return enqueue(name, async () => {
      await fsp.mkdir(dir, { recursive: true });
      // Write beside the file, then swap it in, so a crash never leaves half a file.
      const temp = `${file(name)}.${process.pid}.${++counter}.tmp`;
      try {
        await fsp.writeFile(temp, text, "utf8");
        await fsp.rename(temp, file(name));
      } catch (error) {
        await fsp.rm(temp, { force: true }).catch(() => {});
        throw error;
      }
    });
  }

  async function remove(name) {
    checkName(name);
    return enqueue(name, () => fsp.rm(file(name), { force: true }));
  }

  /** Keep a damaged file under a new name so a later save can't destroy it. */
  async function setAside(name, text) {
    checkName(name);
    const savedAs = `${name}.damaged-${stamp()}`;
    await write(savedAs, text);
    return { savedAs: `${savedAs}.json` };
  }

  /** Names of the real data files (no damaged copies or half-written files). */
  async function list() {
    let entries;
    try {
      entries = await fsp.readdir(dir);
    } catch (error) {
      if (error && error.code === "ENOENT") return [];
      throw error;
    }
    return entries
      .filter((entry) => entry.endsWith(".json"))
      .map((entry) => entry.slice(0, -5))
      .filter((name) => NAME.test(name) && !isDamaged(name))
      .sort();
  }

  /** Copy every data file into backups/<label>/. Returns the folder, or null if there was nothing. */
  async function snapshot(label) {
    const names = await list();
    if (names.length === 0) return null;
    const target = path.join(backups, label);
    await fsp.mkdir(target, { recursive: true });
    for (const name of names) {
      await fsp.copyFile(file(name), path.join(target, `${name}.json`));
    }
    return target;
  }

  /** Keep the newest `keep` folders whose name starts with `prefix`. */
  async function prune(prefix, keep) {
    let entries;
    try {
      entries = await fsp.readdir(backups);
    } catch {
      return;
    }
    const old = entries
      .filter((entry) => entry.startsWith(prefix))
      .sort()
      .reverse()
      .slice(keep);
    for (const entry of old) {
      await fsp.rm(path.join(backups, entry), { recursive: true, force: true }).catch(() => {});
    }
  }

  /** One automatic safety copy per day, so a bad edit can be rolled back. */
  async function dailySnapshot() {
    const label = `auto-${today()}`;
    try {
      await fsp.access(path.join(backups, label));
      return null;
    } catch {
      // not made yet today
    }
    const made = await snapshot(label);
    await prune("auto-", DAILY_KEEP);
    return made;
  }

  async function buildBackup() {
    const files = {};
    for (const name of await list()) {
      const result = await read(name);
      if (result.status === "ok") files[name] = result.text;
    }
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      createdAt: new Date().toISOString(),
      files,
    };
  }

  /** Replace all data with a backup. The current data is copied to backups/ first. */
  async function restore(files) {
    const safety = await snapshot(`before-restore-${stamp()}`);
    await prune("before-restore-", RESTORE_KEEP);
    const keep = new Set(Object.keys(files));
    for (const name of await list()) {
      if (!keep.has(name)) await remove(name);
    }
    for (const [name, text] of Object.entries(files)) await write(name, text);
    return { safety };
  }

  return {
    root,
    dir,
    backups,
    read,
    write,
    remove,
    setAside,
    list,
    snapshot,
    dailySnapshot,
    buildBackup,
    restore,
  };
}

/** Check backup text and return its files. Throws an Error with a plain-language message. */
function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file is not an Orion Worship backup.");
  }
  if (!data || typeof data !== "object" || data.format !== BACKUP_FORMAT) {
    throw new Error("This file is not an Orion Worship backup.");
  }
  if (data.version !== BACKUP_VERSION) {
    throw new Error("This backup was made by a different version of Orion Worship.");
  }
  if (!data.files || typeof data.files !== "object" || Array.isArray(data.files)) {
    throw new Error("This backup has no data in it.");
  }
  const files = {};
  for (const [name, content] of Object.entries(data.files)) {
    if (!NAME.test(name) || name.includes("..") || isDamaged(name)) {
      throw new Error(`This backup contains an unexpected entry (${name}).`);
    }
    if (typeof content !== "string") throw new Error(`"${name}" in this backup is not readable.`);
    try {
      JSON.parse(content);
    } catch {
      throw new Error(`"${name}" in this backup is damaged.`);
    }
    files[name] = content;
  }
  if (Object.keys(files).length === 0) throw new Error("This backup has no data in it.");
  return { files, createdAt: typeof data.createdAt === "string" ? data.createdAt : null };
}

module.exports = { createStore, parseBackup, BACKUP_FORMAT, BACKUP_VERSION };
