import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  buildBrowserLaunchCommand,
  buildElectronEnv,
  clearStaleBrowserSession,
  commandMatchesProfileDir,
  ELECTRON_HANDOFF_EXIT_CODE,
  findElectronBinary,
  hasMacArm64Slice,
  isDirectEntrypoint,
  isProfileLockedByLiveBrowser,
  parseSingletonLockPid,
  tryFocusExistingMacApp,
} from "./launch-app.mjs";

const CPU_TYPE_X86_64 = 0x01000007;
const CPU_TYPE_ARM64 = 0x0100000c;

function writeFixture(dir, name, buf) {
  const filePath = join(dir, name);
  writeFileSync(filePath, buf);
  return filePath;
}

test("hasMacArm64Slice identifies thin arm64, universal fat, fat64, and x86_64-only Mach-O files", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "citadel-macho-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const thinArm64 = Buffer.alloc(16);
  thinArm64.writeUInt32BE(0xcffaedfe, 0);
  thinArm64.writeUInt32LE(CPU_TYPE_ARM64, 4);
  assert.equal(hasMacArm64Slice(writeFixture(dir, "thin-arm64", thinArm64)), true);

  const thinX64 = Buffer.alloc(16);
  thinX64.writeUInt32BE(0xcffaedfe, 0);
  thinX64.writeUInt32LE(CPU_TYPE_X86_64, 4);
  assert.equal(hasMacArm64Slice(writeFixture(dir, "thin-x64", thinX64)), false);

  const universal = Buffer.alloc(8 + 2 * 20);
  universal.writeUInt32BE(0xcafebabe, 0);
  universal.writeUInt32BE(2, 4);
  universal.writeUInt32BE(CPU_TYPE_X86_64, 8);
  universal.writeUInt32BE(CPU_TYPE_ARM64, 8 + 20);
  assert.equal(hasMacArm64Slice(writeFixture(dir, "universal", universal)), true);

  const fatX64Only = Buffer.alloc(8 + 20);
  fatX64Only.writeUInt32BE(0xcafebabe, 0);
  fatX64Only.writeUInt32BE(1, 4);
  fatX64Only.writeUInt32BE(CPU_TYPE_X86_64, 8);
  assert.equal(hasMacArm64Slice(writeFixture(dir, "fat-x64", fatX64Only)), false);

  const fat64 = Buffer.alloc(8 + 2 * 32);
  fat64.writeUInt32BE(0xcafebabf, 0);
  fat64.writeUInt32BE(2, 4);
  fat64.writeUInt32BE(CPU_TYPE_X86_64, 8);
  fat64.writeUInt32BE(CPU_TYPE_ARM64, 8 + 32);
  assert.equal(hasMacArm64Slice(writeFixture(dir, "fat64-arm64", fat64)), true);

  assert.equal(hasMacArm64Slice(writeFixture(dir, "script", Buffer.from("#!/bin/sh\n"))), false);
  assert.equal(hasMacArm64Slice(join(dir, "does-not-exist")), false);
});

test("buildBrowserLaunchCommand forces native arm64 on Apple Silicon (including under Rosetta) only for arm64-capable binaries", () => {
  const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const args = ["--app=http://127.0.0.1:4242/"];

  const wrappedNative = buildBrowserLaunchCommand(chrome, args, {
    platform: "darwin",
    arch: "arm64",
    checkExecutable: (p) => p === "/usr/bin/arch",
    checkArm64Slice: () => true,
  });
  assert.deepEqual(wrappedNative, {
    command: "/usr/bin/arch",
    args: ["-arm64", chrome, "--app=http://127.0.0.1:4242/"],
  });

  const wrappedRosetta = buildBrowserLaunchCommand(chrome, args, {
    platform: "darwin",
    arch: "x64",
    checkExecutable: (p) => p === "/usr/bin/arch",
    checkArm64Slice: () => true,
    checkRosetta: () => true,
  });
  assert.deepEqual(wrappedRosetta, {
    command: "/usr/bin/arch",
    args: ["-arm64", chrome, "--app=http://127.0.0.1:4242/"],
  });

  const intelMac = buildBrowserLaunchCommand(chrome, args, {
    platform: "darwin",
    arch: "x64",
    checkExecutable: () => true,
    checkArm64Slice: () => true,
    checkRosetta: () => false,
  });
  assert.deepEqual(intelMac, { command: chrome, args });

  const intelBrowser = buildBrowserLaunchCommand(chrome, args, {
    platform: "darwin",
    arch: "arm64",
    checkExecutable: () => true,
    checkArm64Slice: () => false,
  });
  assert.deepEqual(intelBrowser, { command: chrome, args });

  const nonDarwin = buildBrowserLaunchCommand("google-chrome", args, {
    platform: "linux",
    arch: "arm64",
    checkExecutable: () => true,
    checkArm64Slice: () => true,
  });
  assert.deepEqual(nonDarwin, { command: "google-chrome", args });
});

test("isDirectEntrypoint matches case-insensitively on win32", () => {
  assert.equal(
    isDirectEntrypoint("c:\\Citadel\\launch-app.mjs", "C:\\Citadel\\launch-app.mjs", "win32"),
    true
  );
  assert.equal(
    isDirectEntrypoint("/tmp/launch-app.mjs", "/tmp/other.mjs", "darwin"),
    false
  );
});

test("parseSingletonLockPid and commandMatchesProfileDir validate Chrome profile processes", () => {
  assert.equal(parseSingletonLockPid("MacBook-Pro.local-45649"), 45649);
  assert.equal(parseSingletonLockPid("my-host-name-1234"), 1234);
  assert.equal(parseSingletonLockPid("invalid-lock"), null);
  assert.equal(parseSingletonLockPid(""), null);

  const profile = "/Users/adam/.citadel-agents-app-profile";
  assert.equal(
    commandMatchesProfileDir(
      `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome --app=http://127.0.0.1:4242/ --user-data-dir=${profile} --no-first-run`,
      profile
    ),
    true
  );
  assert.equal(
    commandMatchesProfileDir(
      `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome --user-data-dir=${profile}-4343`,
      profile
    ),
    false
  );

  const spacedProfile = "/Users/Adam Moore/.citadel-agents-app-profile";
  assert.equal(
    commandMatchesProfileDir(
      `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome --user-data-dir=${spacedProfile} --no-first-run`,
      spacedProfile
    ),
    true
  );
});

test("tryFocusExistingMacApp focuses an existing window and skips non-darwin platforms", async () => {
  const calls = [];
  const res = await tryFocusExistingMacApp("/Users/adam/.citadel-agents-app-profile", {
    platform: "darwin",
    findInstance: () => ({ pid: 45649, ppid: 45640, lockAgeMs: 10000 }),
    focusPid: (pid) => {
      calls.push(["focus", pid]);
      return "focused";
    },
    terminateAndWait: async (pid) => {
      calls.push(["terminate", pid]);
    },
  });
  assert.equal(res, "focused");
  assert.deepEqual(calls, [["focus", 45649]]);

  let findCalled = false;
  for (const platform of ["win32", "linux"]) {
    const nonMac = await tryFocusExistingMacApp("/Users/adam/.citadel-agents-app-profile", {
      platform,
      findInstance: () => {
        findCalled = true;
        return { pid: 123, ppid: null, lockAgeMs: 10000 };
      },
    });
    assert.equal(nonMac, "launch");
  }
  assert.equal(findCalled, false);

  const noneTerminates = [];
  const noneRes = await tryFocusExistingMacApp("/Users/adam/.citadel-agents-app-profile", {
    platform: "darwin",
    findInstance: () => ({ pid: 45649, ppid: 45640, lockAgeMs: 10000 }),
    focusPid: () => "none",
    terminateAndWait: async (pid) => {
      noneTerminates.push(pid);
    },
  });
  assert.equal(noneRes, "launch");
  assert.deepEqual(noneTerminates, []);
});

test("tryFocusExistingMacApp terminates orphaned 0-window Chrome, respects boot grace, and recovers on grace exhaustion", async () => {
  const orphanCalls = [];
  const orphanRes = await tryFocusExistingMacApp("/Users/adam/.citadel-agents-app-profile", {
    platform: "darwin",
    findInstance: () => ({ pid: 45649, ppid: 45640, lockAgeMs: 10000 }),
    focusPid: () => "no-window",
    terminateAndWait: async (pid, ppid) => {
      orphanCalls.push([pid, ppid]);
    },
  });
  assert.equal(orphanRes, "terminated");
  assert.deepEqual(orphanCalls, [[45649, 45640]]);

  let attempts = 0;
  const bootTerminates = [];
  const bootRes = await tryFocusExistingMacApp("/Users/adam/.citadel-agents-app-profile", {
    platform: "darwin",
    findInstance: () => ({ pid: 45649, ppid: 45640, lockAgeMs: 200 }),
    focusPid: () => (++attempts >= 2 ? "focused" : "no-window"),
    terminateAndWait: async (pid) => {
      bootTerminates.push(pid);
    },
    sleep: async () => {},
  });
  assert.equal(bootRes, "focused");
  assert.deepEqual(bootTerminates, []);

  const exhaustedTerminates = [];
  const exhaustedRes = await tryFocusExistingMacApp("/Users/adam/.citadel-agents-app-profile", {
    platform: "darwin",
    findInstance: () => ({ pid: 45649, ppid: 45640, lockAgeMs: 200 }),
    focusPid: () => "no-window",
    terminateAndWait: async (pid, ppid) => {
      exhaustedTerminates.push([pid, ppid]);
    },
    sleep: async () => {},
  });
  assert.equal(exhaustedRes, "terminated");
  assert.deepEqual(exhaustedTerminates, [[45649, 45640]]);
});

test("clearStaleBrowserSession removes saved Chrome sessions and normalizes exit_type without touching live profiles", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "citadel-profile-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const defaultDir = join(dir, "Default");
  const sessionsDir = join(defaultDir, "Sessions");
  mkdirSync(sessionsDir, { recursive: true });
  writeFileSync(join(sessionsDir, "Session_123"), "chrome://newtab/");
  writeFileSync(join(sessionsDir, "Tabs_123"), "chrome://newtab/");
  writeFileSync(join(defaultDir, "Last Session"), "stale");
  writeFileSync(join(defaultDir, "Cookies"), "keep-me");
  writeFileSync(
    join(defaultDir, "Preferences"),
    JSON.stringify({
      browser: { app_window_placement: { left: 22 } },
      profile: { exit_type: "Crashed", exited_cleanly: false },
    })
  );

  const skipped = await clearStaleBrowserSession(dir, { isLocked: () => true });
  assert.equal(skipped, false);
  assert.equal(existsSync(sessionsDir), true);

  const cleaned = await clearStaleBrowserSession(dir, { isLocked: () => false });
  assert.equal(cleaned, true);
  assert.equal(existsSync(sessionsDir), false);
  assert.equal(existsSync(join(defaultDir, "Last Session")), false);
  assert.equal(existsSync(join(defaultDir, "Cookies")), true);

  const prefs = JSON.parse(readFileSync(join(defaultDir, "Preferences"), "utf8"));
  assert.equal(prefs.profile.exit_type, "Normal");
  assert.equal(prefs.profile.exited_cleanly, true);
  assert.deepEqual(prefs.browser, { app_window_placement: { left: 22 } });

  writeFileSync(
    join(defaultDir, "Preferences"),
    JSON.stringify({ profile: { exit_type: "Crashed" } })
  );
  await clearStaleBrowserSession(dir, {
    isLocked: () => false,
    renameFile: async () => {
      throw new Error("simulated rename failure");
    },
  });
  const leftoverTmps = readdirSync(defaultDir).filter((f) => f.includes(".citadel-tmp-"));
  assert.deepEqual(leftoverTmps, []);
});

test("isProfileLockedByLiveBrowser fails closed on invalid locks and verifies live profile commands", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "citadel-lock-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  assert.equal(isProfileLockedByLiveBrowser(dir, { platform: "darwin" }), false);

  const lockPath = join(dir, "SingletonLock");
  writeFileSync(lockPath, "not-a-symlink");
  assert.equal(isProfileLockedByLiveBrowser(dir, { platform: "darwin" }), true);
  rmSync(lockPath);

  if (process.platform !== "win32") {
    symlinkSync("MacBook-Pro.local-42424", lockPath);
    assert.equal(
      isProfileLockedByLiveBrowser(dir, {
        platform: "darwin",
        checkPidAlive: () => false,
      }),
      false
    );
    assert.equal(
      isProfileLockedByLiveBrowser(dir, {
        platform: "darwin",
        checkPidAlive: () => true,
        readCommand: () => `/Applications/Google Chrome --user-data-dir=${dir}`,
      }),
      true
    );
    assert.equal(
      isProfileLockedByLiveBrowser(dir, {
        platform: "darwin",
        checkPidAlive: () => true,
        readCommand: () => "/usr/sbin/unrelated-daemon",
      }),
      false
    );
    assert.equal(
      isProfileLockedByLiveBrowser(dir, {
        platform: "darwin",
        checkPidAlive: () => true,
        readCommand: () => "",
      }),
      true
    );
  }
});

test("findElectronBinary resolves platform binary, honors path.txt, rejects traversal, and supports chrome override", () => {
  const repo = "/fake/citadel";
  const macBin = join(repo, "node_modules", "electron", "dist", "Electron.app", "Contents", "MacOS", "Electron");
  const winBin = join(repo, "node_modules", "electron", "dist", "electron.exe");

  assert.equal(
    findElectronBinary(repo, {
      platform: "darwin",
      env: {},
      readFile: () => "Electron.app/Contents/MacOS/Electron\n",
      checkExecutable: (p) => p === macBin,
    }),
    macBin
  );

  for (const maliciousPath of [
    "../escape.exe",
    "sub/../../escape.exe",
    "C:evil.exe",
    "C:\\Windows\\System32\\cmd.exe",
    "/usr/bin/sh",
    "electron.exe\0bad",
  ]) {
    assert.equal(
      findElectronBinary(repo, {
        platform: "win32",
        env: {},
        readFile: () => maliciousPath,
        checkExecutable: (p) => p === winBin,
      }),
      winBin,
      `should reject malicious path.txt entry: ${JSON.stringify(maliciousPath)}`
    );
  }

  assert.equal(
    findElectronBinary(repo, {
      platform: "darwin",
      env: { CITADEL_APP_SHELL: "chrome" },
      readFile: () => "Electron.app/Contents/MacOS/Electron",
      checkExecutable: () => true,
    }),
    null
  );
});

test("buildElectronEnv strips ELECTRON_RUN_AS_NODE case-insensitively and sets Citadel shell env vars", () => {
  const env = buildElectronEnv(
    {
      PATH: "/usr/bin",
      ELECTRON_RUN_AS_NODE: "1",
      electron_run_as_node: "1",
      Electron_Run_As_Node: "1",
    },
    { appUrl: "http://127.0.0.1:4242/", port: 4242, profileDir: "/tmp/profile" }
  );
  for (const key of Object.keys(env)) {
    assert.notEqual(key.toUpperCase(), "ELECTRON_RUN_AS_NODE");
  }
  assert.equal(env.CITADEL_APP_URL, "http://127.0.0.1:4242/");
  assert.equal(env.CITADEL_PORT, "4242");
  assert.equal(env.CITADEL_PROFILE_DIR, "/tmp/profile");
  assert.equal(env.CITADEL_LAUNCHER_HANDOFF, "1");
  assert.equal(ELECTRON_HANDOFF_EXIT_CODE, 76);
});
