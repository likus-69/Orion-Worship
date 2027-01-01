// Orion Worship desktop shell.
//
// Opens the workspace in one window, and the projector output (`/present`) in
// a full-screen window on the second screen when there is one.
//
// The built app (dist/) is served from a private `orion://app/` address rather
// than file://, so it behaves like a normal secure site: saved songs and plans
// live in the same place every time the app starts.
const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  protocol,
  net,
  screen,
  shell,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const { createStore, parseBackup } = require("./data.cjs");

const DIST = path.join(__dirname, "..", "dist");
const ORIGIN = "orion://app";
const PRELOAD = path.join(__dirname, "preload.cjs");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "orion",
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

/** Map an orion:// address to a file inside dist/, falling back to the app page. */
function resolveFile(requestUrl) {
  const { pathname } = new URL(requestUrl);
  const relative = decodeURIComponent(pathname).replace(/^\/+/, "");
  const file = path.resolve(DIST, relative);
  // Never serve anything outside dist/.
  const inside = file === DIST || file.startsWith(DIST + path.sep);
  if (inside && fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  // Unknown paths are app routes (e.g. /present): the router handles them.
  return path.join(DIST, "index.html");
}

// Songs, plans and media live in plain files in Documents\Orion Worship.
// ORION_DATA_DIR lets tests (or a portable setup) use another folder.
const store = createStore(
  process.env.ORION_DATA_DIR || path.join(app.getPath("documents"), "Orion Worship"),
);

let mainWindow = null;
let presentWindow = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: "#0e0f1a",
    title: "Orion Worship",
    icon: path.join(DIST, "icons", "icon-512.png"),
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      preload: PRELOAD,
    },
  });
  mainWindow.loadURL(`${ORIGIN}/`);
  mainWindow.on("closed", () => {
    mainWindow = null;
    // Closing the workspace ends the session, including the projector window.
    if (presentWindow && !presentWindow.isDestroyed()) presentWindow.close();
  });
}

/** The screen the operator window is not on, if there is one. */
function projectorDisplay() {
  const displays = screen.getAllDisplays();
  if (displays.length < 2) return null;
  const here = mainWindow
    ? screen.getDisplayMatching(mainWindow.getBounds())
    : screen.getPrimaryDisplay();
  return displays.find((d) => d.id !== here.id) ?? null;
}

function openPresentWindow() {
  if (presentWindow && !presentWindow.isDestroyed()) {
    presentWindow.show();
    presentWindow.focus();
    return;
  }
  const display = projectorDisplay();
  const options = {
    backgroundColor: "#000000",
    title: "Orion Worship — Output",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      preload: PRELOAD,
    },
  };
  presentWindow = new BrowserWindow(
    display
      ? { ...options, ...display.bounds, frame: false, fullscreen: true }
      : { ...options, width: 1280, height: 720 },
  );
  presentWindow.loadURL(`${ORIGIN}/present`);
  presentWindow.on("closed", () => {
    presentWindow = null;
  });
}

/** Only the app's own pages may use the data channels. */
function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    const url = event.senderFrame ? event.senderFrame.url : "";
    if (!url.startsWith(ORIGIN + "/")) throw new Error("Not allowed");
    return fn(event, ...args);
  });
}

function registerDataChannels() {
  handle("files:read", (_e, name) => store.read(name));
  handle("files:write", (_e, name, text) => store.write(name, text));
  handle("files:remove", (_e, name) => store.remove(name));
  handle("files:setAside", (_e, name, text) => store.setAside(name, text));

  handle("data:info", () => ({ path: store.root, backups: store.backups }));
  handle("data:openFolder", async () => {
    await fs.promises.mkdir(store.root, { recursive: true });
    const problem = await shell.openPath(store.root);
    return problem ? { ok: false, error: problem } : { ok: true };
  });

  handle("data:backup", async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const date = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(parent, {
      title: "Back up Orion Worship",
      defaultPath: path.join(app.getPath("documents"), `Orion-Worship-backup-${date}.json`),
      filters: [{ name: "Orion Worship backup", extensions: ["json"] }],
    });
    if (canceled || !filePath) return { ok: false, canceled: true };
    const backup = await store.buildBackup();
    await fs.promises.writeFile(filePath, JSON.stringify(backup, null, 2), "utf8");
    return { ok: true, path: filePath, count: Object.keys(backup.files).length };
  });

  handle("data:restore", async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const picked = await dialog.showOpenDialog(parent, {
      title: "Restore Orion Worship from a backup",
      properties: ["openFile"],
      filters: [{ name: "Orion Worship backup", extensions: ["json"] }],
    });
    if (picked.canceled || picked.filePaths.length === 0) return { ok: false, canceled: true };

    let backup;
    try {
      backup = parseBackup(await fs.promises.readFile(picked.filePaths[0], "utf8"));
    } catch (error) {
      return { ok: false, error: error.message };
    }

    const when = backup.createdAt ? new Date(backup.createdAt).toLocaleString() : "an unknown date";
    const { response } = await dialog.showMessageBox(parent, {
      type: "warning",
      buttons: ["Restore", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      title: "Restore backup",
      message: `Replace everything with the backup from ${when}?`,
      detail:
        "Your current songs, service plan and media will be replaced. " +
        `A copy of what you have now is kept in:\n${store.backups}`,
    });
    if (response !== 0) return { ok: false, canceled: true };

    const { safety } = await store.restore(backup.files);
    // Every window reads its data again from the restored files.
    for (const win of BrowserWindow.getAllWindows()) win.webContents.reload();
    return { ok: true, safety };
  });
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  registerDataChannels();
  store.dailySnapshot().catch(() => {});

  protocol.handle("orion", (request) =>
    net.fetch(pathToFileURL(resolveFile(request.url)).toString()),
  );

  // Every window the app opens goes through here. The output page gets the
  // projector window; web links open in the normal browser; nothing else opens.
  app.on("web-contents-created", (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith(ORIGIN + "/present")) {
        openPresentWindow();
      } else if (/^https?:/i.test(url)) {
        shell.openExternal(url);
      }
      return { action: "deny" };
    });
  });

  createMainWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// Only one copy of the app at a time, so two windows never fight over the saved songs.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}
