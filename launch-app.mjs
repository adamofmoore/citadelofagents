#!/usr/bin/env node
/**
 * Citadel of Agents â€” Zero-Dependency Native Desktop App Launcher
 *
 * Opens Citadel of Agents in a chromeless standalone desktop window (Chrome/Edge/Brave --app mode)
 * with its own app profile & taskbar icon, while keeping http://127.0.0.1:4242 accessible in any
 * regular browser tab simultaneously.
 *
 * Lifecycle:
 * - Reuses an already-running local Citadel server if /api/health responds (and leaves it running on exit).
 * - Otherwise silently starts server.mjs, waits for /api/health, and cleanly shuts it down when the
 *   standalone app window closes.
 */

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

  const cleanupServer = () => {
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

  try {
    const alreadyRunning = await isServerHealthy();

    if (!alreadyRunning) {
      serverProc = spawn(process.execPath, [path.join(__dirname, "server.mjs")], {
        cwd: __dirname,
        env: {
          ...process.env,
          CITADEL_HOST: "127.0.0.1",
          CITADEL_PORT: String(PORT),
        },
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      });

      serverProc.on("error", (err) => {
        serverSpawnError = err;
        serverExited = true;
      });
      serverProc.on("exit", () => {
        serverExited = true;
      });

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
    }

    const browser = findChromiumBrowser();
    if (!browser) {
      // No Chromium browser installed; open default browser and keep server detached if we started it
      openFallbackDefaultBrowser(`${BASE_URL}/`);
      handoffServer();
      detachSignals();
      return;
    }

    await fsp.mkdir(PROFILE_DIR, { recursive: true });
    const browserArgs = [
      `--app=${BASE_URL}/`,
      `--user-data-dir=${PROFILE_DIR}`,
      "--class=CitadelOfAgents",
      "--window-size=1480,920",
      "--no-first-run",
      "--no-default-browser-check",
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
        // Exit code 0 within 2.5s indicates Chromium handed off to an already-open profile window.
        // Non-zero exit within 2.5s indicates Chromium failed to launch; fall back to default browser.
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
