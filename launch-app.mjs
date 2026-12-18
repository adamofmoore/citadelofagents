#!/usr/bin/env node
/**
 * Citadel of Agents - Zero-Dependency Native Desktop App Launcher
 *
 * Opens Citadel of Agents in a seamless standalone desktop window — preferring the lightweight
 * Electron shell (native Windows caption buttons & macOS traffic lights integrated directly into
 * the dark top HUD, with single-instance focus) and automatically falling back to Chrome/Edge
 * --app mode when Electron is not installed — while keeping http://127.0.0.1:4242 accessible in
 * any regular browser tab simultaneously.
 *
 * Lifecycle:
 * - Reuses an already-running local Citadel server if /api/health responds (and leaves it running on exit).
 * - Otherwise checks for a clean fast-forward git update (bounded 3.5s, opt-out via CITADEL_AUTO_UPDATE=0),
 *   silently starts server.mjs under supervision (supporting live in-app Update & Restart), and cleanly
 *   shuts it down when the standalone app window closes.
 */

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { autoUpdateIfClean, RESTART_EXIT_CODE } from "./updater.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parsePort() {
  let rawPort = null;
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (/^--port=\d+$/.test(arg)) {
      rawPort = Number(arg.split("=")[1]);
      break;
    }
    if (arg === "--port" && i + 1 < process.argv.length && /^\d+$/.test(process.argv[i + 1])) {
      rawPort = Number(process.argv[i + 1]);
      break;
    }
  }
  const raw = rawPort ?? Number(process.env.CITADEL_PORT || process.env.PORT || 4242);
  return Number.isInteger(raw) && raw >= 1 && raw <= 65535 ? raw : 4242;
}

const PORT = parsePort();
const BASE_URL = `http://127.0.0.1:${PORT}`;
const PROFILE_DIR = path.join(
  os.homedir(),
  PORT === 4242 ? ".citadel-agents-app-profile" : `.citadel-agents-app-profile-${PORT}`
);

async function isServerHealthy(timeoutMs = 800) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE_URL}/api/health`, {
      cache: "no-store",
      signal: ctrl.signal,
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return Boolean(
      data?.ok === true &&
        (data.port === PORT || "brainDir" in data || "codexDir" in data)
    );
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function waitForServer(timeoutMs = 10000, shouldAbort = () => false) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isServerHealthy(600)) return true;
    if (shouldAbort()) {
      return await isServerHealthy(500);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

function isExecutableFile(filePath) {
  if (!filePath) return false;
  try {
    if (!fs.statSync(filePath).isFile()) return false;
    if (process.platform === "win32") return true;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findFirstExecutable(candidates) {
  for (const c of candidates) {
    if (isExecutableFile(c)) return c;
  }
  return null;
}

function findInPath(names) {
  const pathEnv = process.env.PATH || "";
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  for (const name of names) {
    for (const dir of dirs) {
      const full = path.join(dir, name);
      if (isExecutableFile(full)) return full;
    }
  }
  return null;
}

export const ELECTRON_HANDOFF_EXIT_CODE = 76;

export function findElectronBinary(
  repoRoot = __dirname,
  {
    platform = process.platform,
    env = process.env,
    checkExecutable = isExecutableFile,
    readFile = (p) => fs.readFileSync(p, "utf8"),
  } = {}
) {
  if (String(env?.CITADEL_APP_SHELL || "").trim().toLowerCase() === "chrome") {
    return null;
  }
  const electronPkgDir = path.join(repoRoot, "node_modules", "electron");
  const distDir = path.join(electronPkgDir, "dist");
  const resolvedDistDir = path.resolve(distDir);
  const candidates = [];
  try {
    const rel = String(readFile(path.join(electronPkgDir, "path.txt")) || "").trim();
    if (
      rel &&
      !rel.includes("\0") &&
      !/^[A-Za-z]:/.test(rel) &&
      !path.isAbsolute(rel) &&
      !rel.split(/[\\/]/).includes("..")
    ) {
      const candidate = path.join(distDir, rel);
      const relFromDist = path.relative(resolvedDistDir, path.resolve(candidate));
      if (relFromDist && !relFromDist.startsWith("..") && !path.isAbsolute(relFromDist)) {
        candidates.push(candidate);
      }
    }
  } catch {
    // ignore missing path.txt
  }
  if (platform === "win32") {
    candidates.push(path.join(distDir, "electron.exe"));
  } else if (platform === "darwin") {
    candidates.push(path.join(distDir, "Electron.app", "Contents", "MacOS", "Electron"));
  } else {
    candidates.push(path.join(distDir, "electron"));
  }
  for (const candidate of candidates) {
    if (checkExecutable(candidate)) return candidate;
  }
  return null;
}

export function buildElectronEnv(baseEnv, { appUrl, port, profileDir }) {
  const env = {
    ...baseEnv,
    CITADEL_APP_URL: appUrl,
    CITADEL_PORT: String(port),
    CITADEL_PROFILE_DIR: profileDir,
    CITADEL_LAUNCHER_HANDOFF: "1",
  };
  // Prevent parent IDE/Electron terminals from forcing Electron into headless Node mode
  // (case-insensitive sweep handles Windows mixed-case keys copied into a plain object)
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === "ELECTRON_RUN_AS_NODE") {
      delete env[key];
    }
  }
  return env;
}

function findChromiumBrowser() {
  if (process.platform === "win32") {
    const pf = process.env.PROGRAMFILES || "C:\\Program Files";
    const pf86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return findFirstExecutable([
      path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(local, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(local, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(pf, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
      path.join(pf86, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
      path.join(local, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
    ]);
  }
  if (process.platform === "darwin") {
    const userApps = path.join(os.homedir(), "Applications");
    return findFirstExecutable([
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      path.join(userApps, "Google Chrome.app/Contents/MacOS/Google Chrome"),
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      path.join(userApps, "Microsoft Edge.app/Contents/MacOS/Microsoft Edge"),
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
      path.join(userApps, "Brave Browser.app/Contents/MacOS/Brave Browser"),
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      path.join(userApps, "Chromium.app/Contents/MacOS/Chromium"),
    ]);
  }
  return findInPath([
    "google-chrome",
    "google-chrome-stable",
    "chromium",
    "chromium-browser",
    "microsoft-edge",
    "microsoft-edge-stable",
    "brave-browser",
    "brave-browser-stable",
  ]);
}

const CPU_TYPE_ARM64 = 0x0100000c;

export function hasMacArm64Slice(filePath) {
  if (!filePath) return false;
  let fd = null;
  try {
    fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(4096);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    if (bytesRead < 8) return false;

    const magicBE = buf.readUInt32BE(0);
    if (magicBE === 0xfeedfacf) {
      return buf.readUInt32BE(4) === CPU_TYPE_ARM64;
    }
    if (magicBE === 0xcffaedfe) {
      return buf.readUInt32LE(4) === CPU_TYPE_ARM64;
    }
    if (magicBE === 0xcafebabe || magicBE === 0xcafebabf) {
      const entrySize = magicBE === 0xcafebabe ? 20 : 32;
      const maxEntries = Math.floor((bytesRead - 8) / entrySize);
      const count = Math.min(buf.readUInt32BE(4), maxEntries);
      for (let i = 0; i < count; i++) {
        if (buf.readUInt32BE(8 + i * entrySize) === CPU_TYPE_ARM64) {
          return true;
        }
      }
      return false;
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

let cachedRosettaTranslated = null;

function isMacRosettaTranslated() {
  if (cachedRosettaTranslated !== null) return cachedRosettaTranslated;
  try {
    const sysctlBin = isExecutableFile("/usr/sbin/sysctl") ? "/usr/sbin/sysctl" : "sysctl";
    const out = execFileSync(sysctlBin, ["-in", "sysctl.proc_translated"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    cachedRosettaTranslated = out.trim() === "1";
  } catch {
    cachedRosettaTranslated = false;
  }
  return cachedRosettaTranslated;
}

export function buildBrowserLaunchCommand(
  browser,
  browserArgs,
  {
    platform = process.platform,
    arch = process.arch,
    archBin = "/usr/bin/arch",
    checkExecutable = isExecutableFile,
    checkArm64Slice = hasMacArm64Slice,
    checkRosetta = isMacRosettaTranslated,
  } = {}
) {
  const isAppleSilicon =
    platform === "darwin" && (arch === "arm64" || (arch === "x64" && checkRosetta()));
  if (isAppleSilicon && checkExecutable(archBin) && checkArm64Slice(browser)) {
    return {
      command: archBin,
      args: ["-arm64", browser, ...browserArgs],
    };
  }
  return {
    command: browser,
    args: browserArgs,
  };
}

export function parseSingletonLockPid(linkTarget) {
  if (typeof linkTarget !== "string") return null;
  const match = /-(\d+)$/.exec(linkTarget.trim());
  if (!match) return null;
  const pid = Number(match[1]);
  return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
}

export function commandMatchesProfileDir(commandLine, profileDir) {
  if (typeof commandLine !== "string" || !profileDir) return false;
  const flag = `--user-data-dir=${profileDir}`;
  let idx = commandLine.indexOf(flag);
  while (idx !== -1) {
    const before = idx === 0 ? " " : commandLine[idx - 1];
    const after = commandLine[idx + flag.length];
    if (/\s/.test(before) && (after === undefined || /\s/.test(after))) {
      return true;
    }
    idx = commandLine.indexOf(flag, idx + 1);
  }
  return false;
}

function psUtf8Env() {
  const env = { ...process.env, LC_CTYPE: "UTF-8" };
  delete env.LC_ALL;
  return env;
}

function readProcessCommand(pid) {
  try {
    const psBin = isExecutableFile("/bin/ps") ? "/bin/ps" : "ps";
    return execFileSync(psBin, ["-ww", "-p", String(pid), "-o", "command="], {
      encoding: "utf8",
      env: psUtf8Env(),
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

function findRunningMacProfileInstance(profileDir) {
  const lockPath = path.join(profileDir, "SingletonLock");
  let linkTarget;
  let lockAgeMs = Infinity;
  try {
    linkTarget = fs.readlinkSync(lockPath);
    const st = fs.lstatSync(lockPath);
    lockAgeMs = Math.max(0, Date.now() - st.mtimeMs);
  } catch {
    return null;
  }
  const pid = parseSingletonLockPid(linkTarget);
  if (!pid) return null;
  try {
    const psBin = isExecutableFile("/bin/ps") ? "/bin/ps" : "ps";
    const line = execFileSync(psBin, ["-ww", "-p", String(pid), "-o", "ppid=,command="], {
      encoding: "utf8",
      env: psUtf8Env(),
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const match = /^(\d+)\s+(.+)$/.exec(line);
    if (!match) return null;
    const ppid = Number(match[1]);
    const cmd = match[2];
    if (!commandMatchesProfileDir(cmd, profileDir)) return null;
    return { pid, ppid: Number.isSafeInteger(ppid) && ppid > 1 ? ppid : null, lockAgeMs };
  } catch {
    return null;
  }
}

const MAC_FOCUS_WINDOW_JXA = `
ObjC.import("AppKit");
ObjC.import("CoreGraphics");
function isObjCNil(obj) {
  return !obj || (typeof obj.isNil === "function" && obj.isNil());
}
function run(argv) {
  const pid = Number(argv[0]);
  if (!Number.isInteger(pid) || pid <= 0) return "none";
  const app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(pid);
  if (isObjCNil(app) || app.terminated) return "none";
  const raw = $.CGWindowListCopyWindowInfo($.kCGWindowListOptionAll, $.kCGNullWindowID);
  const arrObj = raw ? ObjC.castRefToObject(raw) : null;
  const list = isObjCNil(arrObj) ? [] : ObjC.deepUnwrap(arrObj) || [];
  const hasWindow = list.some(function (w) {
    if (w.kCGWindowOwnerPID !== pid || w.kCGWindowLayer !== 0) return false;
    const b = w.kCGWindowBounds;
    return Boolean(b && b.Width >= 200 && b.Height >= 120);
  });
  if (!hasWindow) return "no-window";
  if (app.hidden) app.unhide;
  const ok = app.activateWithOptions(
    $.NSApplicationActivateAllWindows | $.NSApplicationActivateIgnoringOtherApps
  );
  return ok ? "focused" : "none";
}
`;

function focusMacWindowByPid(pid) {
  try {
    const osascriptBin = isExecutableFile("/usr/bin/osascript")
      ? "/usr/bin/osascript"
      : "osascript";
    const out = execFileSync(
      osascriptBin,
      ["-l", "JavaScript", "-e", MAC_FOCUS_WINDOW_JXA, String(pid)],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 4000,
      }
    ).trim();
    if (out === "focused" || out === "no-window") return out;
    return "none";
  } catch {
    return "none";
  }
}

function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}

async function waitForPidExit(pid, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isPidAlive(pid)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return !isPidAlive(pid);
}

async function defaultTerminateAndWait(pid, ppid = null, timeoutMs = 2000) {
  const parentIsLauncher =
    ppid && ppid !== process.pid && readProcessCommand(ppid).includes("launch-app.mjs");
  try {
    process.kill(pid, "SIGTERM");
  } catch {
    return;
  }
  const exited = await waitForPidExit(pid, timeoutMs);
  if (!exited) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // ignore
    }
    await waitForPidExit(pid, 500);
  }
  if (parentIsLauncher) {
    await waitForPidExit(ppid, 800);
  }
}

export async function tryFocusExistingMacApp(
  profileDir,
  {
    platform = process.platform,
    findInstance = findRunningMacProfileInstance,
    focusPid = focusMacWindowByPid,
    terminateAndWait = defaultTerminateAndWait,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    bootGraceMs = 3000,
  } = {}
) {
  if (platform !== "darwin") return "launch";
  const existing = findInstance(profileDir);
  if (!existing) return "launch";

  let status = focusPid(existing.pid);
  if (status === "focused") return "focused";

  if (status === "no-window" && existing.lockAgeMs < bootGraceMs) {
    for (let i = 0; i < 10; i++) {
      await sleep(150);
      status = focusPid(existing.pid);
      if (status === "focused") return "focused";
      if (status === "none") return "launch";
    }
  }

  if (status === "no-window") {
    await terminateAndWait(existing.pid, existing.ppid ?? null);
    return "terminated";
  }
  return "launch";
}

export function isProfileLockedByLiveBrowser(
  profileDir,
  {
    platform = process.platform,
    checkPidAlive = isPidAlive,
    readCommand = readProcessCommand,
  } = {}
) {
  if (platform === "win32") {
    const lockFile = path.join(profileDir, "lockfile");
    let fd = null;
    try {
      fd = fs.openSync(lockFile, "r+");
      return false;
    } catch (err) {
      if (err?.code === "ENOENT") return false;
      return true;
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // ignore
        }
      }
    }
  }
  const lockPath = path.join(profileDir, "SingletonLock");
  let target;
  try {
    target = fs.readlinkSync(lockPath);
  } catch (err) {
    return err?.code !== "ENOENT";
  }
  const pid = parseSingletonLockPid(target);
  if (!pid) return true;
  if (!checkPidAlive(pid)) return false;
  const cmd = readCommand(pid);
  if (!cmd) return true;
  return commandMatchesProfileDir(cmd, profileDir);
}

export async function clearStaleBrowserSession(
  profileDir,
  {
    platform = process.platform,
    isLocked = (dir) => isProfileLockedByLiveBrowser(dir, { platform }),
    renameFile = fsp.rename,
  } = {}
) {
  if (!profileDir || isLocked(profileDir)) return false;

  const defaultDir = path.join(profileDir, "Default");
  if (!fs.existsSync(defaultDir)) return false;

  const staleTargets = [
    path.join(defaultDir, "Sessions"),
    path.join(defaultDir, "Current Session"),
    path.join(defaultDir, "Current Tabs"),
    path.join(defaultDir, "Last Session"),
    path.join(defaultDir, "Last Tabs"),
  ];
  for (const target of staleTargets) {
    try {
      await fsp.rm(target, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }

  const prefsPath = path.join(defaultDir, "Preferences");
  try {
    const raw = await fsp.readFile(prefsPath, "utf8");
    const prefs = JSON.parse(raw);
    if (prefs && typeof prefs === "object") {
      if (!prefs.profile || typeof prefs.profile !== "object") {
        prefs.profile = {};
      }
      const hasUncleanExitType = prefs.profile.exit_type !== "Normal";
      const hasUncleanFlag =
        "exited_cleanly" in prefs.profile && prefs.profile.exited_cleanly !== true;
      if (hasUncleanExitType || hasUncleanFlag) {
        prefs.profile.exit_type = "Normal";
        if ("exited_cleanly" in prefs.profile) {
          prefs.profile.exited_cleanly = true;
        }
        const tmpPath = `${prefsPath}.citadel-tmp-${process.pid}`;
        try {
          await fsp.writeFile(tmpPath, JSON.stringify(prefs), {
            encoding: "utf8",
            mode: 0o600,
          });
          await renameFile(tmpPath, prefsPath);
        } catch (writeErr) {
          await fsp.rm(tmpPath, { force: true }).catch(() => {});
          throw writeErr;
        }
      }
    }
  } catch {
    // Missing or unreadable Preferences is fine on a fresh profile
  }

  return true;
}

function openFallbackDefaultBrowser(url) {
  let child;
  if (process.platform === "win32") {
    child = spawn(process.env.ComSpec || "cmd.exe", ["/c", "start", "", url], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
  } else if (process.platform === "darwin") {
    child = spawn("open", [url], { detached: true, stdio: "ignore" });
  } else {
    child = spawn("xdg-open", [url], { detached: true, stdio: "ignore" });
  }
  child.on("error", () => {
    // Best-effort fallback; ignore missing browser opener
  });
  child.unref();
}

async function main() {
  let serverProc = null;
  let serverExited = false;
  let serverSpawnError = null;
  let serverDetachedForHandoff = false;
  let shuttingDown = false;
  let restartTimer = null;

  const MAX_RESTARTS_IN_WINDOW = 5;
  const RESTART_WINDOW_MS = 60_000;
  const restartTimestamps = [];

  const spawnSupervisedServer = (isRestart = false) => {
    serverExited = false;
    serverSpawnError = null;
    const proc = spawn(process.execPath, [path.join(__dirname, "server.mjs")], {
      cwd: __dirname,
      env: {
        ...process.env,
        CITADEL_HOST: "127.0.0.1",
        CITADEL_PORT: String(PORT),
        CITADEL_SUPERVISED: "1",
        CITADEL_SUPERVISOR_PID: String(process.pid),
        ...(isRestart ? { CITADEL_RESTART_RETRY: "1" } : {}),
      },
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    serverProc = proc;

    proc.on("error", (err) => {
      if (serverProc !== proc) return;
      serverSpawnError = err;
      serverExited = true;
    });
    proc.on("exit", (code) => {
      if (serverProc !== proc) return;
      serverExited = true;
      // Clean in-app "Update & Restart" requested by server.mjs
      if (code === RESTART_EXIT_CODE && !shuttingDown && !serverDetachedForHandoff) {
        const now = Date.now();
        while (restartTimestamps.length > 0 && now - restartTimestamps[0] > RESTART_WINDOW_MS) {
          restartTimestamps.shift();
        }
        if (restartTimestamps.length >= MAX_RESTARTS_IN_WINDOW) {
          console.error(
            `[citadel-app] Aborting auto-restart: server restarted ${MAX_RESTARTS_IN_WINDOW} times within ${RESTART_WINDOW_MS / 1000}s.`
          );
          return;
        }
        restartTimestamps.push(now);
        const backoffMs = Math.min(2000, 120 * restartTimestamps.length);
        if (restartTimer) clearTimeout(restartTimer);
        restartTimer = setTimeout(() => {
          restartTimer = null;
          if (!shuttingDown && !serverDetachedForHandoff) {
            spawnSupervisedServer(true);
          }
        }, backoffMs);
      }
    });
    return proc;
  };

  const cleanupServer = () => {
    shuttingDown = true;
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    if (serverDetachedForHandoff) return;
    if (serverProc && !serverExited && !serverProc.killed && serverProc.exitCode === null) {
      try {
        serverProc.kill();
      } catch {
        // ignore
      }
      serverProc.unref();
    }
  };

  const handoffServer = () => {
    serverDetachedForHandoff = true;
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    if (serverProc) {
      serverProc.unref();
    }
  };

  const onSignal = () => {
    cleanupServer();
    process.exit(0);
  };
  const detachSignals = () => {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  const ensureServer = async () => {
    const alreadyRunning = await isServerHealthy();
    if (alreadyRunning) return;

    // Fast, bounded silent update before booting server (skipped if offline, dirty, or disabled)
    await autoUpdateIfClean(__dirname, { timeoutMs: 3500 });

    spawnSupervisedServer(false);

    const ready = await waitForServer(10000, () => serverExited || Boolean(serverSpawnError));
    if (!ready) {
      cleanupServer();
      const reason = serverSpawnError ? ` (${serverSpawnError.message})` : "";
      console.error(`[citadel-app] Server failed to start on ${BASE_URL}${reason}`);
      process.exit(1);
    }

    // If our spawned server exited (e.g. rapid double-click race) while another Citadel
    // server is now healthy on BASE_URL, do not treat the dead handle as ours.
    if (serverExited) {
      serverProc = null;
    }
  };

  const launchChromiumApp = async () => {
    const existingStatus = await tryFocusExistingMacApp(PROFILE_DIR);
    if (existingStatus === "focused") {
      await ensureServer();
      handoffServer();
      detachSignals();
      return;
    }

    await ensureServer();

    const browser = findChromiumBrowser();
    if (!browser) {
      openFallbackDefaultBrowser(`${BASE_URL}/`);
      handoffServer();
      detachSignals();
      return;
    }

    await fsp.mkdir(PROFILE_DIR, { recursive: true });
    await clearStaleBrowserSession(PROFILE_DIR);

    const browserArgs = [
      `--app=${BASE_URL}/`,
      `--user-data-dir=${PROFILE_DIR}`,
      "--class=CitadelOfAgents",
      "--window-size=1480,920",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-session-crashed-bubble",
    ];

    const launchCmd = buildBrowserLaunchCommand(browser, browserArgs);
    const appStartedAt = Date.now();
    let appFinished = false;
    const appProc = spawn(launchCmd.command, launchCmd.args, {
      stdio: "ignore",
      windowsHide: false,
    });

    appProc.on("error", () => {
      if (appFinished) return;
      appFinished = true;
      openFallbackDefaultBrowser(`${BASE_URL}/`);
      handoffServer();
      detachSignals();
    });

    appProc.on("exit", (code) => {
      if (appFinished) return;
      appFinished = true;
      const elapsed = Date.now() - appStartedAt;
      if (elapsed < 2500) {
        if (code !== 0 && code !== null) {
          openFallbackDefaultBrowser(`${BASE_URL}/`);
        }
        handoffServer();
        detachSignals();
        return;
      }
      cleanupServer();
      detachSignals();
    });
  };

  try {
    const electronEntry = path.join(__dirname, "desktop", "main.mjs");
    const electronBin = fs.existsSync(electronEntry) ? findElectronBinary(__dirname) : null;

    if (electronBin) {
      await ensureServer();
      await fsp.mkdir(PROFILE_DIR, { recursive: true });

      const launchCmd = buildBrowserLaunchCommand(electronBin, [electronEntry]);
      const appStartedAt = Date.now();
      let appFinished = false;
      const appProc = spawn(launchCmd.command, launchCmd.args, {
        cwd: __dirname,
        env: buildElectronEnv(process.env, {
          appUrl: `${BASE_URL}/`,
          port: PORT,
          profileDir: PROFILE_DIR,
        }),
        stdio: "ignore",
        windowsHide: false,
      });

      appProc.on("error", () => {
        if (appFinished) return;
        appFinished = true;
        launchChromiumApp().catch((err) => {
          cleanupServer();
          detachSignals();
          console.error("[citadel-app] Fallback launch error:", err?.message || err);
          process.exit(1);
        });
      });

      appProc.on("exit", (code) => {
        if (appFinished) return;
        appFinished = true;
        if (code === ELECTRON_HANDOFF_EXIT_CODE) {
          // Second instance focused the live Electron window; leave server running
          handoffServer();
          detachSignals();
          return;
        }
        const elapsed = Date.now() - appStartedAt;
        if (elapsed < 2500 && code !== 0 && code !== null) {
          launchChromiumApp().catch((err) => {
            cleanupServer();
            detachSignals();
            console.error("[citadel-app] Fallback launch error:", err?.message || err);
            process.exit(1);
          });
          return;
        }
        cleanupServer();
        detachSignals();
      });
      return;
    }

    await launchChromiumApp();
  } catch (err) {
    cleanupServer();
    detachSignals();
    throw err;
  }
}

function normalizePathForCompare(filePath, platform = process.platform) {
  let resolved;
  try {
    resolved =
      typeof fs.realpathSync.native === "function"
        ? fs.realpathSync.native(filePath)
        : fs.realpathSync(filePath);
  } catch {
    resolved = path.resolve(filePath);
  }
  return platform === "win32" ? resolved.toLowerCase() : resolved;
}

export function isDirectEntrypoint(
  argv1 = process.argv[1],
  modulePath = __filename,
  platform = process.platform
) {
  if (!argv1) return false;
  return (
    normalizePathForCompare(argv1, platform) ===
    normalizePathForCompare(modulePath, platform)
  );
}

if (isDirectEntrypoint()) {
  main().catch((err) => {
    console.error("[citadel-app] Fatal error:", err?.message || err);
    process.exit(1);
  });
}
