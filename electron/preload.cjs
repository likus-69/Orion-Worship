// The only things the app's page can ask the desktop shell to do.
const { contextBridge, ipcRenderer } = require("electron");

const call = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld("orionDesktop", {
  files: {
    read: (name) => call("files:read", name),
    write: (name, text) => call("files:write", name, text),
    remove: (name) => call("files:remove", name),
    setAside: (name, text) => call("files:setAside", name, text),
  },
  data: {
    info: () => call("data:info"),
    openFolder: () => call("data:openFolder"),
    backup: () => call("data:backup"),
    restore: () => call("data:restore"),
  },
});
