import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  checkForUpdates,
  applyUpdate,
  autoUpdateIfClean,
} from "./updater.mjs";

function git(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function createRepoFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "citadel-updater-test-"));
  const remoteDir = path.join(root, "remote.git");
  const authorDir = path.join(root, "author");
  const cloneDir = path.join(root, "clone");

  fs.mkdirSync(remoteDir);
  git(remoteDir, ["init", "--bare", "-b", "main"]);

  fs.mkdirSync(authorDir);
  git(authorDir, ["init", "-b", "main"]);
  git(authorDir, ["config", "user.name", "Rick Sanchez"]);
  git(authorDir, ["config", "user.email", "rick@c137.local"]);
  fs.writeFileSync(path.join(authorDir, "version.txt"), "v1\n");
  git(authorDir, ["add", "version.txt"]);
  git(authorDir, ["commit", "-m", "Initial commit v1"]);
  git(authorDir, ["remote", "add", "origin", remoteDir]);
  git(authorDir, ["push", "-u", "origin", "main"]);

  git(root, ["clone", "--branch", "main", remoteDir, cloneDir]);
  git(cloneDir, ["config", "user.name", "Morty Smith"]);
  git(cloneDir, ["config", "user.email", "morty@c137.local"]);

  return {
    root,
    remoteDir,
    authorDir,
    cloneDir,
    pushUpstreamCommit(file, content, msg) {
      fs.writeFileSync(path.join(authorDir, file), content);
      git(authorDir, ["add", file]);
      git(authorDir, ["commit", "-m", msg]);
      git(authorDir, ["push", "origin", "main"]);
    },
    cleanup() {
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}

test("reports up_to_date when clone matches origin/main", async () => {
  const fx = createRepoFixture();
  try {
    const res = await checkForUpdates(fx.cloneDir);
    assert.equal(res.supported, true);
    assert.equal(res.status, "up_to_date");
    assert.equal(res.behind, 0);
    assert.equal(res.ahead, 0);
    assert.equal(res.updateAvailable, false);
    assert.equal(res.canAutoUpdate, false);
    assert.equal(res.branch, "main");
    assert.equal(res.upstream, "origin/main");
  } finally {
    fx.cleanup();
  }
});

test("detects incoming commits and fast-forwards cleanly on applyUpdate", async () => {
  const fx = createRepoFixture();
  try {
    fx.pushUpstreamCommit("version.txt", "v2\n", "Add Meeseeks polish");
    fx.pushUpstreamCommit("notes.txt", "portal math\n", "Tune portal swirl");

    const check = await checkForUpdates(fx.cloneDir);
    assert.equal(check.status, "update_available");
    assert.equal(check.behind, 2);
    assert.equal(check.ahead, 0);
    assert.equal(check.updateAvailable, true);
    assert.equal(check.canAutoUpdate, true);
    assert.equal(check.commits.length, 2);
    assert.equal(check.commits[0].subject, "Tune portal swirl");
    assert.equal(check.commits[1].subject, "Add Meeseeks polish");

    const applied = await applyUpdate(fx.cloneDir);
    assert.equal(applied.ok, true);
    assert.equal(applied.updated, true);
    assert.equal(applied.commitsApplied, 2);
    assert.equal(fs.readFileSync(path.join(fx.cloneDir, "version.txt"), "utf8").trim(), "v2");
    assert.equal(fs.readFileSync(path.join(fx.cloneDir, "notes.txt"), "utf8").trim(), "portal math");

    const after = await checkForUpdates(fx.cloneDir);
    assert.equal(after.status, "up_to_date");
    assert.equal(after.behind, 0);
  } finally {
    fx.cleanup();
  }
});

test("refuses auto-update when local working tree has uncommitted edits", async () => {
  const fx = createRepoFixture();
  try {
    fx.pushUpstreamCommit("version.txt", "v2\n", "Remote update");
    fs.writeFileSync(path.join(fx.cloneDir, "version.txt"), "local-edit\n");

    const check = await checkForUpdates(fx.cloneDir);
    assert.equal(check.status, "dirty");
    assert.equal(check.dirty, true);
    assert.equal(check.updateAvailable, true);
    assert.equal(check.canAutoUpdate, false);

    const applied = await applyUpdate(fx.cloneDir);
    assert.equal(applied.ok, false);
    assert.equal(applied.updated, false);
    assert.equal(fs.readFileSync(path.join(fx.cloneDir, "version.txt"), "utf8"), "local-edit\n");
  } finally {
    fx.cleanup();
  }
});

test("refuses auto-update when local branch has diverged with unpushed commits", async () => {
  const fx = createRepoFixture();
  try {
    fx.pushUpstreamCommit("remote.txt", "remote\n", "Remote change");
    fs.writeFileSync(path.join(fx.cloneDir, "local.txt"), "local\n");
    git(fx.cloneDir, ["add", "local.txt"]);
    git(fx.cloneDir, ["commit", "-m", "Local unpushed commit"]);

    const check = await checkForUpdates(fx.cloneDir);
    assert.equal(check.status, "diverged");
    assert.equal(check.ahead, 1);
    assert.equal(check.behind, 1);
    assert.equal(check.canAutoUpdate, false);

    const applied = await applyUpdate(fx.cloneDir);
    assert.equal(applied.ok, false);
    assert.equal(applied.updated, false);
  } finally {
    fx.cleanup();
  }
});

test("autoUpdateIfClean updates automatically when enabled and respects CITADEL_AUTO_UPDATE=0", async () => {
  const fx = createRepoFixture();
  try {
    fx.pushUpstreamCommit("version.txt", "v3\n", "Auto ship v3");

    const skipped = await autoUpdateIfClean(fx.cloneDir, {
      env: { ...process.env, CITADEL_AUTO_UPDATE: "0" },
    });
    assert.equal(skipped.updated, false);
    assert.equal(skipped.skipped, "disabled");
    assert.equal(fs.readFileSync(path.join(fx.cloneDir, "version.txt"), "utf8").trim(), "v1");

    const updated = await autoUpdateIfClean(fx.cloneDir, {
      env: { ...process.env, CITADEL_AUTO_UPDATE: "1" },
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.updated, true);
    assert.equal(fs.readFileSync(path.join(fx.cloneDir, "version.txt"), "utf8").trim(), "v3");
  } finally {
    fx.cleanup();
  }
});

test("handles non-git directory gracefully without throwing", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "citadel-nogit-"));
  try {
    const check = await checkForUpdates(tmp);
    assert.equal(check.supported, false);
    assert.equal(check.status, "unsupported");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("refuses detached HEAD and reports diverged", async () => {
  const fx = createRepoFixture();
  try {
    const headSha = git(fx.cloneDir, ["rev-parse", "HEAD"]);
    git(fx.cloneDir, ["checkout", "--detach", headSha]);

    const check = await checkForUpdates(fx.cloneDir);
    assert.equal(check.supported, true);
    assert.equal(check.status, "diverged");
    assert.equal(check.canAutoUpdate, false);

    const applied = await applyUpdate(fx.cloneDir);
    assert.equal(applied.ok, false);
    assert.equal(applied.updated, false);
  } finally {
    fx.cleanup();
  }
});

test("autoUpdateIfClean skips network fetch when working tree is dirty", async () => {
  const fx = createRepoFixture();
  try {
    // Point origin at an unreachable local path; dirty startup check must skip fetch completely
    git(fx.cloneDir, ["remote", "set-url", "origin", path.join(fx.root, "missing-remote.git")]);
    fs.writeFileSync(path.join(fx.cloneDir, "version.txt"), "dirty-edit\n");

    const res = await autoUpdateIfClean(fx.cloneDir, { timeoutMs: 2500 });
    assert.equal(res.ok, true);
    assert.equal(res.updated, false);
    assert.equal(res.state.status, "dirty");
    assert.equal(res.state.dirty, true);
    assert.equal(res.state.canAutoUpdate, false);
  } finally {
    fx.cleanup();
  }
});

test("reports offline when remote is unreachable on clean repo", async () => {
  const fx = createRepoFixture();
  try {
    git(fx.cloneDir, ["remote", "set-url", "origin", path.join(fx.root, "missing-remote.git")]);

    const check = await checkForUpdates(fx.cloneDir, { timeoutMs: 2500 });
    assert.equal(check.supported, true);
    assert.equal(check.status, "offline");
    assert.equal(check.updateAvailable, false);
    assert.equal(check.canAutoUpdate, false);
    assert.ok(check.reason);
  } finally {
    fx.cleanup();
  }
});
