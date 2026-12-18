import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  buildBrowserLaunchCommand,
  hasMacArm64Slice,
  isDirectEntrypoint,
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
