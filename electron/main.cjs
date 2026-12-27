// Orion Worship desktop shell.
//
// Opens the workspace in one window, and the projector output (`/present`) in
// a full-screen window on the second screen when there is one.
//
// The built app (dist/) is served from a private `orion://app/` address rather
// than file://, so it behaves like a normal secure site: saved songs and plans
// live in the same place every time the app starts.
const { app, BrowserWindow, Menu, protocol, net, screen, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const DIST = path.join(__dirname, "..", "dist");
const ORIGIN = "orion://app";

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
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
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
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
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

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);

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
