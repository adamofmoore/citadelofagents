"use strict";

const { contextBridge, ipcRenderer } = require("electron");

const platform = process.platform;
const titlebarStyle = platform === "darwin" ? "macos-inset" : "wco-overlay";

contextBridge.exposeInMainWorld("citadelDesktop", Object.freeze({
  isElectron: true,
  platform,
  titlebarStyle,
  onFullscreenChange(callback) {
    if (typeof callback !== "function") return () => {};
    const handler = (_event, isFullscreen) => {
      try {
        callback(Boolean(isFullscreen));
      } catch {
        // ignore renderer callback errors
      }
    };
    ipcRenderer.on("citadel:fullscreen-change", handler);
    return () => {
      ipcRenderer.removeListener("citadel:fullscreen-change", handler);
    };
  },
}));
