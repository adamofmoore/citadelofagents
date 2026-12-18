/**
 * Citadel of Agents — Lightweight Seamless Electron Desktop Shell
 *
 * Hosts the local Citadel web app (http://127.0.0.1:<port>/) in a clean native window
 * where Windows minimize/maximize/close buttons and macOS traffic lights blend directly
 * into the dark top HUD bar (no separate OS titlebar above the app).
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, Menu, nativeTheme, screen, session, shell } from "electron";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");
const MIN_WINDOW_WIDTH = 920;
const MIN_WINDOW_HEIGHT = 620;
const HANDOFF_EXIT_CODE = 76;

function parsePort() {
  const raw = Number(process.env.CITADEL_PORT || process.env.PORT || 4242);
  return Number.isInteger(raw) && raw >= 1 && raw <= 65535 ? raw : 4242;
}

const PORT = parsePort();
const DEFAULT_URL = `http://127.0.0.1:${PORT}/`;

function resolveAppUrl() {
  const candidate = process.env.CITADEL_APP_URL || DEFAULT_URL;
  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === "http:" &&
      !parsed.username &&
      !parsed.password &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")
    ) {
      return parsed.toString();
    }
  } catch {
    // fall back to default loopback URL
  }
  return DEFAULT_URL;
}

const APP_URL = resolveAppUrl();
const APP_ORIGIN = new URL(APP_URL).origin;
const PROFILE_DIR =
  process.env.CITADEL_PROFILE_DIR ||
  path.join(
    os.homedir(),
    PORT === 4242 ? ".citadel-agents-app-profile" : `.citadel-agents-app-profile-${PORT}`
  );

const ELECTRON_USER_DATA_DIR = path.join(PROFILE_DIR, "electron-shell");
const WINDOW_STATE_FILE = path.join(ELECTRON_USER_DATA_DIR, "window-state.json");

// Keep Electron cache & persisted window bounds isolated per Citadel port
try {
  fs.mkdirSync(ELECTRON_USER_DATA_DIR, { recursive: true });
  app.setPath("userData", ELECTRON_USER_DATA_DIR);
} catch {
  // ignore and use default Electron userData
}

app.setName("Citadel of Agents");
if (process.platform === "win32") {
  app.setAppUserModelId("com.adamofmoore.citadelofagents");
}

// Single-instance lock: double-clicking the desktop icon focuses the live window
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  // When launched via launch-app.mjs, exit with HANDOFF_EXIT_CODE so the launcher
  // can unambiguously distinguish single-instance focus handoff from a quick window close.
  const handoffExit = process.env.CITADEL_LAUNCHER_HANDOFF === "1" ? HANDOFF_EXIT_CODE : 0;
  app.exit(handoffExit);
}

let mainWindow = null;
let lastSavedStateJson = null;

function clampSizeToWorkArea(width, height, area) {
  if (!area) return { width, height };
  const clampedW = Math.min(width, Math.max(200, area.width));
  const clampedH = Math.min(height, Math.max(200, area.height));
  return { width: clampedW, height: clampedH };
}

function loadWindowState() {
  const primaryArea = screen.getPrimaryDisplay()?.workArea;
  const defaultSize = clampSizeToWorkArea(1480, 920, primaryArea);
  const fallback = { width: defaultSize.width, height: defaultSize.height, isMaximized: false };
  try {
    const raw = fs.readFileSync(WINDOW_STATE_FILE, "utf8");
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return fallback;
    lastSavedStateJson = raw;
    const width = Number.isFinite(saved.width)
      ? Math.max(MIN_WINDOW_WIDTH, Math.round(saved.width))
      : fallback.width;
    const height = Number.isFinite(saved.height)
      ? Math.max(MIN_WINDOW_HEIGHT, Math.round(saved.height))
      : fallback.height;
    const clampedDefault = clampSizeToWorkArea(width, height, primaryArea);
    const state = {
      width: clampedDefault.width,
      height: clampedDefault.height,
      isMaximized: Boolean(saved.isMaximized),
    };
    if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      const targetRect = {
        x: Math.round(saved.x),
        y: Math.round(saved.y),
        width,
        height,
      };
      const display = screen.getDisplayMatching(targetRect);
      const area = display?.workArea;
      if (area) {
        const clamped = clampSizeToWorkArea(width, height, area);
        const clampedX = Math.max(area.x, Math.min(targetRect.x, area.x + area.width - clamped.width));
        const clampedY = Math.max(area.y, Math.min(targetRect.y, area.y + area.height - clamped.height));
        state.width = clamped.width;
        state.height = clamped.height;
        state.x = clampedX;
        state.y = clampedY;
      }
    }
    return state;
  } catch {
    return fallback;
  }
}

function serializeWindowState(win) {
  if (!win || win.isDestroyed() || win.isMinimized()) return null;
  const isMaximized = win.isMaximized();
  const bounds = isMaximized || win.isFullScreen() ? win.getNormalBounds() : win.getBounds();
  if (!bounds || bounds.width < 200 || bounds.height < 200) return null;
  return JSON.stringify({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    isMaximized,
  });
}

let stateWriteInFlight = false;
let pendingStateJson = null;

function saveWindowStateAsync(win) {
  try {
    const json = serializeWindowState(win);
    if (!json || json === lastSavedStateJson) return;
    pendingStateJson = json;
    if (stateWriteInFlight) return;
    stateWriteInFlight = true;
    const flush = async () => {
      try {
        while (pendingStateJson !== null) {
          const next = pendingStateJson;
          pendingStateJson = null;
          if (next === lastSavedStateJson) continue;
          const tmpFile = `${WINDOW_STATE_FILE}.tmp-${process.pid}`;
          try {
            await fsp.writeFile(tmpFile, next, "utf8");
            await fsp.rename(tmpFile, WINDOW_STATE_FILE);
            lastSavedStateJson = next;
          } catch {
            await fsp.rm(tmpFile, { force: true }).catch(() => {});
          }
        }
      } catch {
        // non-fatal
      } finally {
        stateWriteInFlight = false;
      }
    };
    flush();
  } catch {
    // non-fatal
  }
}

function saveWindowStateSync(win) {
  try {
    const json = serializeWindowState(win);
    if (!json || json === lastSavedStateJson) return;
    pendingStateJson = null;
    fs.mkdirSync(path.dirname(WINDOW_STATE_FILE), { recursive: true });
    fs.writeFileSync(WINDOW_STATE_FILE, json, "utf8");
    lastSavedStateJson = json;
  } catch {
    // non-fatal
  }
}

function isSafeExternalUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function resolveWindowIcon() {
  const candidates =
    process.platform === "win32"
      ? [
          path.join(REPO_ROOT, "public", "favicon.ico"),
          path.join(REPO_ROOT, "public", "icon-512.png"),
        ]
      : [path.join(REPO_ROOT, "public", "icon-512.png")];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

function buildAppMenu() {
  if (process.platform === "darwin") {
    const template = [
      {
        label: app.name,
        submenu: [
          { role: "about" },
          { type: "separator" },
          { role: "services" },
          { type: "separator" },
          { role: "hide" },
          { role: "hideOthers" },
          { role: "unhide" },
          { type: "separator" },
          { role: "quit" },
        ],
      },
      {
        label: "Edit",
        submenu: [
          { role: "undo" },
          { role: "redo" },
          { type: "separator" },
          { role: "cut" },
          { role: "copy" },
          { role: "paste" },
          { role: "selectAll" },
        ],
      },
      {
        label: "View",
        submenu: [
          { role: "reload" },
          { role: "forceReload" },
          { role: "toggleDevTools" },
          { type: "separator" },
          { role: "resetZoom" },
          { role: "zoomIn" },
          { role: "zoomOut" },
          { type: "separator" },
          { role: "togglefullscreen" },
        ],
      },
      {
        label: "Window",
        submenu: [
          { role: "minimize" },
          { role: "zoom" },
          { type: "separator" },
          { role: "front" },
        ],
      },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  } else {
    // Keep Windows/Linux window completely clean (no top menu bar)
    Menu.setApplicationMenu(null);
  }
}

function createMainWindow() {
  nativeTheme.themeSource = "dark";
  const winState = loadWindowState();
  const iconPath = resolveWindowIcon();

  const windowOptions = {
    title: "Citadel of Agents",
    width: winState.width,
    height: winState.height,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    backgroundColor: "#080c13",
    show: false,
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  };

  if (typeof winState.x === "number" && typeof winState.y === "number") {
    windowOptions.x = winState.x;
    windowOptions.y = winState.y;
  }

  if (process.platform === "darwin") {
    windowOptions.titleBarStyle = "hiddenInset";
    // Center macOS 12px traffic lights vertically inside the 58px .topbar
    windowOptions.trafficLightPosition = { x: 16, y: 22 };
  } else {
    // Seamless native Windows/Linux caption buttons blended directly into the 58px .topbar
    windowOptions.titleBarStyle = "hidden";
    windowOptions.titleBarOverlay = {
      color: "#00000000",
      symbolColor: "#c8d9dc",
      height: 57,
    };
  }

  const win = new BrowserWindow(windowOptions);
  mainWindow = win;

  let saveTimer = null;
  let revealTimer = null;
  let retryTimer = null;
  let loadRetryCount = 0;

  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveWindowStateAsync(win);
    }, 350);
  };

  win.on("resize", scheduleSave);
  win.on("move", scheduleSave);
  win.on("maximize", scheduleSave);
  win.on("unmaximize", scheduleSave);
  win.on("close", () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    saveWindowStateSync(win);
  });

  const emitFullscreen = (flag) => {
    if (!win.isDestroyed()) {
      win.webContents.send("citadel:fullscreen-change", Boolean(flag));
    }
  };
  win.on("enter-full-screen", () => emitFullscreen(true));
  win.on("leave-full-screen", () => emitFullscreen(false));

  win.webContents.on("did-finish-load", () => {
    loadRetryCount = 0;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    emitFullscreen(win.isFullScreen());
  });

  // Restrict navigation & redirects to the local Citadel server; open external links in default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: "deny" };
  });

  const guardNavigation = (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.origin === APP_ORIGIN) return;
    } catch {
      // block malformed URLs
    }
    event.preventDefault();
    if (isSafeExternalUrl(targetUrl)) {
      shell.openExternal(targetUrl).catch(() => {});
    }
  };
  win.webContents.on("will-navigate", guardNavigation);
  win.webContents.on("will-redirect", guardNavigation);
  win.webContents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });

  // Allow Ctrl+R / F5 reload and Ctrl+Shift+I DevTools on Windows/Linux even with menu hidden
  if (process.platform !== "darwin") {
    win.webContents.on("before-input-event", (event, input) => {
      if (input.type !== "keyDown") return;
      const key = String(input.key || "").toLowerCase();
      if (key === "f5" || (input.control && !input.alt && key === "r")) {
        event.preventDefault();
        if (input.shift) {
          win.webContents.reloadIgnoringCache();
        } else {
          win.webContents.reload();
        }
      } else if (
        key === "f12" ||
        (input.control && input.shift && !input.alt && key === "i")
      ) {
        event.preventDefault();
        win.webContents.toggleDevTools();
      } else if (key === "f11") {
        event.preventDefault();
        win.setFullScreen(!win.isFullScreen());
      }
    });
  }

  let shown = false;
  const revealWindow = () => {
    if (revealTimer) {
      clearTimeout(revealTimer);
      revealTimer = null;
    }
    if (shown || win.isDestroyed()) return;
    shown = true;
    if (winState.isMaximized) {
      win.maximize();
    }
    win.show();
    win.focus();
  };

  win.once("ready-to-show", revealWindow);
  // Fallback reveal in case page load stalls briefly
  revealTimer = setTimeout(revealWindow, 2500);

  // Retry cleanly if server is momentarily restarting during in-app Update & Restart
  win.webContents.on("did-fail-load", (_event, errorCode, _errorDesc, _validatedUrl, isMainFrame) => {
    if (!isMainFrame || errorCode === -3 || win.isDestroyed()) return; // ERR_ABORTED or subframe
    if (retryTimer) return;
    loadRetryCount += 1;
    const delayMs = Math.min(2500, 600 * loadRetryCount);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (!win.isDestroyed()) {
        win.loadURL(APP_URL).catch(() => {});
      }
    }, delayMs);
  });

  win.on("closed", () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (revealTimer) {
      clearTimeout(revealTimer);
      revealTimer = null;
    }
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (mainWindow === win) mainWindow = null;
  });

  win.loadURL(APP_URL).catch(() => {});
}

const ALLOWED_PERMISSIONS = new Set(["fullscreen", "clipboard-sanitized-write"]);

function configureSessionHardening() {
  const ses = session.defaultSession;
  if (!ses) return;
  ses.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents?.getURL?.() || "";
    let sameOrigin = false;
    try {
      sameOrigin = new URL(url).origin === APP_ORIGIN;
    } catch {
      sameOrigin = false;
    }
    callback(sameOrigin && ALLOWED_PERMISSIONS.has(permission));
  });
  ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    return requestingOrigin === APP_ORIGIN && ALLOWED_PERMISSIONS.has(permission);
  });
}

if (gotSingleInstanceLock) {
  app.on("second-instance", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (process.platform === "darwin") {
      app.focus({ steal: true });
    }
    mainWindow.show();
    mainWindow.focus();
  });

  app.on("open-url", (event) => {
    event.preventDefault();
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (process.platform === "darwin") {
        app.focus({ steal: true });
      }
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    configureSessionHardening();
    buildAppMenu();
    if (process.platform === "darwin" && app.dock) {
      const iconPng = path.join(REPO_ROOT, "public", "icon-512.png");
      if (fs.existsSync(iconPng)) {
        try {
          app.dock.setIcon(iconPng);
        } catch {
          // ignore
        }
      }
    }
    createMainWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      } else if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        app.focus({ steal: true });
        mainWindow.show();
        mainWindow.focus();
      }
    });
  });

  app.on("window-all-closed", () => {
    app.quit();
  });
}
