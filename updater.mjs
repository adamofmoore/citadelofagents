/**
 * Citadel of Agents â€” Zero-Dependency Safe Git Auto-Updater
 *
 * Checks upstream git branch (default: tracked upstream or origin/main) without ever
 * hanging on interactive prompts, and applies fast-forward-only updates when the local
 * working tree is completely clean and strictly behind upstream.
 */

import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_REPO_DIR = __dirname;
export const RESTART_EXIT_CODE = 75;

const SAFE_GIT_ENV = {
  GIT_TERMINAL_PROMPT: "0",
  GIT_ASKPASS: "",
  SSH_ASKPASS: "",
  SSH_ASKPASS_REQUIRE: "never",
  GCM_INTERACTIVE: "never",
  LC_ALL: "C",
};

const VALID_REF_RE = /^(?!-)(?!.*(?:\/\/|\.\.|@\{))[A-Za-z0-9._/-]{1,120}$/;

function isSafeRefPart(str) {
  return (
    Boolean(str) &&
    VALID_REF_RE.test(str) &&
    !str.startsWith("/") &&
    !str.endsWith("/") &&
    str !== "." &&
    str !== ".."
  );
}

export function isAutoUpdateEnabled(env = process.env) {
  const val = String(env.CITADEL_AUTO_UPDATE ?? "1").trim().toLowerCase();
  return val !== "0" && val !== "false" && val !== "off" && val !== "no";
}

function runGit(repoDir, args, timeoutMs = 12000) {
  return new Promise((resolve) => {
    execFile(
      "git",
      args,
      {
        cwd: repoDir,
        timeout: timeoutMs,
        maxBuffer: 512 * 1024,
        windowsHide: true,
        env: { ...process.env, ...SAFE_GIT_ENV },
      },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          code: err ? err.code ?? 1 : 0,
          killed: Boolean(err?.killed),
          stdout: String(stdout || "").trim(),
          stderr: String(stderr || "").trim(),
          error: err ? err.message : null,
        });
      }
    );
  });
}

function hasGitMetadata(repoDir) {
  try {
    return fs.existsSync(path.join(repoDir, ".git"));
  } catch {
    return false;
  }
}

function parseUpstreamRef(upstream) {
  if (!isSafeRefPart(upstream)) return null;
  const slash = upstream.indexOf("/");
  if (slash <= 0 || slash >= upstream.length - 1) return null;
  const remote = upstream.slice(0, slash);
  const remoteBranch = upstream.slice(slash + 1);
  if (!isSafeRefPart(remote) || !isSafeRefPart(remoteBranch)) return null;
  return { remote, remoteBranch, upstreamRef: upstream };
}

function parsePorcelainV2Status(stdout) {
  let oid = null;
  let branch = null;
  let upstream = null;
  let dirty = false;

  for (const rawLine of String(stdout || "").split(/\r?\n/)) {
    if (!rawLine) continue;
    if (rawLine.startsWith("# branch.oid ")) {
      oid = rawLine.slice("# branch.oid ".length).trim();
    } else if (rawLine.startsWith("# branch.head ")) {
      branch = rawLine.slice("# branch.head ".length).trim();
    } else if (rawLine.startsWith("# branch.upstream ")) {
      upstream = rawLine.slice("# branch.upstream ".length).trim();
    } else if (!rawLine.startsWith("# ")) {
      dirty = true;
    }
  }

  return { oid, branch, upstream, dirty };
}

async function resolveUpstream(repoDir, branch, trackedUpstream, timeoutMs) {
  const parsedTracked = parseUpstreamRef(trackedUpstream);
  if (parsedTracked) {
    return parsedTracked;
  }

  // Fallback to origin/<branch> when remote origin exists
  if (!isSafeRefPart(branch)) return null;
  const originCheck = await runGit(repoDir, ["remote", "get-url", "origin"], timeoutMs);
  if (originCheck.ok) {
    return {
      remote: "origin",
      remoteBranch: branch,
      upstreamRef: `origin/${branch}`,
    };
  }
  return null;
}

/**
 * Inspect git repo state and optionally fetch upstream to check for newer commits.
 */
export async function checkForUpdates(repoDir = DEFAULT_REPO_DIR, opts = {}) {
  const checkedAt = new Date().toISOString();
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 12000;
  const doFetch = opts.fetch !== false;
  const skipFetchIfDirty = Boolean(opts.skipFetchIfDirty);
  const enabled = opts.ignoreDisabled ? true : isAutoUpdateEnabled(opts.env || process.env);

  const base = {
    supported: false,
    enabled,
    status: "unsupported",
    branch: null,
    upstream: null,
    currentCommit: null,
    remoteCommit: null,
    ahead: 0,
    behind: 0,
    dirty: false,
    updateAvailable: false,
    canAutoUpdate: false,
    reason: null,
    commits: [],
    checkedAt,
  };

  if (!enabled) {
    return {
      ...base,
      supported: hasGitMetadata(repoDir),
      status: "disabled",
      reason: "Auto-update disabled via CITADEL_AUTO_UPDATE=0",
    };
  }

  if (!hasGitMetadata(repoDir)) {
    return {
      ...base,
      reason: "Not a git repository checkout",
    };
  }

  // Single git spawn gives branch, HEAD oid, tracked upstream, and dirty status (fail-closed if it errors)
  const statusRes = await runGit(
    repoDir,
    ["status", "--porcelain=v2", "--branch"],
    Math.min(timeoutMs, 4000)
  );

  if (!statusRes.ok) {
    return {
      ...base,
      reason: "git is unavailable or repository metadata is unreadable",
    };
  }

  const parsed = parsePorcelainV2Status(statusRes.stdout);
  if (!parsed.oid || parsed.oid === "(initial)") {
    return {
      ...base,
      reason: "git repository has no commits",
    };
  }

  const currentCommit = parsed.oid.slice(0, 7);
  const branch = parsed.branch === "(detached)" ? "HEAD" : parsed.branch;
  const dirty = parsed.dirty;

  if (!branch || branch === "HEAD") {
    return {
      ...base,
      supported: true,
      branch: "HEAD",
      currentCommit,
      dirty,
      status: "diverged",
      reason: "Detached HEAD cannot be fast-forward updated",
    };
  }

  if (dirty && skipFetchIfDirty) {
    return {
      ...base,
      supported: true,
      branch,
      upstream: parseUpstreamRef(parsed.upstream)?.upstreamRef || null,
      currentCommit,
      dirty: true,
      status: "dirty",
      reason: "Local uncommitted changes present; commit or stash before updating",
    };
  }

  const upstreamInfo = await resolveUpstream(
    repoDir,
    branch,
    parsed.upstream,
    Math.min(timeoutMs, 4000)
  );
  if (!upstreamInfo) {
    return {
      ...base,
      supported: true,
      branch,
      currentCommit,
      dirty,
      status: "unsupported",
      reason: "No upstream git remote configured",
    };
  }

  let fetchFailed = false;
  let fetchError = null;
  if (doFetch) {
    const fetchRes = await runGit(
      repoDir,
      ["fetch", "--quiet", "--no-tags", "--", upstreamInfo.remote, upstreamInfo.remoteBranch],
      timeoutMs
    );
    if (!fetchRes.ok) {
      fetchFailed = true;
      fetchError = fetchRes.killed
        ? "Update check timed out"
        : fetchRes.stderr.split("\n")[0] || "Unable to reach git remote";
    }
  }

  const remoteRef = upstreamInfo.upstreamRef;
  const [remoteHeadRes, countsRes] = await Promise.all([
    runGit(repoDir, ["rev-parse", "--short", remoteRef], Math.min(timeoutMs, 4000)),
    runGit(
      repoDir,
      ["rev-list", "--left-right", "--count", `HEAD...${remoteRef}`],
      Math.min(timeoutMs, 4000)
    ),
  ]);

  if (!remoteHeadRes.ok || !countsRes.ok) {
    return {
      ...base,
      supported: true,
      branch,
      upstream: remoteRef,
      currentCommit,
      dirty,
      status: "offline",
      reason: fetchError || `Upstream ref ${remoteRef} not found`,
    };
  }

  const parts = countsRes.stdout.split(/\s+/);
  const ahead = Number(parts[0]) || 0;
  const behind = Number(parts[1]) || 0;
  const remoteCommit = remoteHeadRes.stdout;
  const updateAvailable = behind > 0;

  let commits = [];
  if (updateAvailable) {
    const logRes = await runGit(
      repoDir,
      ["log", "--format=%h%x09%s", "-n", "8", `HEAD..${remoteRef}`],
      Math.min(timeoutMs, 4000)
    );
    if (logRes.ok && logRes.stdout) {
      commits = logRes.stdout
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const tab = line.indexOf("\t");
          if (tab < 0) return { hash: "", subject: line.trim() };
          return {
            hash: line.slice(0, tab).trim(),
            subject: line.slice(tab + 1).trim(),
          };
        });
    }
  }

  let status = "up_to_date";
  let canAutoUpdate = false;
  let reason = null;

  if (fetchFailed && !updateAvailable) {
    status = "offline";
    reason = fetchError;
  } else if (updateAvailable) {
    if (dirty) {
      status = "dirty";
      reason = "Local uncommitted changes present; commit or stash before updating";
    } else if (ahead > 0) {
      status = "diverged";
      reason = `Local branch has ${ahead} unpushed commit(s); merge or rebase manually`;
    } else {
      status = "update_available";
      canAutoUpdate = true;
    }
  }

  return {
    supported: true,
    enabled: true,
    status,
    branch,
    upstream: remoteRef,
    currentCommit,
    remoteCommit,
    ahead,
    behind,
    dirty,
    updateAvailable,
    canAutoUpdate,
    reason,
    commits,
    checkedAt,
  };
}

async function applyCheckedUpdate(repoDir, state, timeoutMs) {
  if (!state.supported || !state.enabled) {
    return {
      ok: false,
      updated: false,
      error: state.reason || "Auto-update is not available",
      state,
    };
  }

  if (state.status === "offline" || state.status === "diverged" || state.status === "dirty") {
    return {
      ok: false,
      updated: false,
      error: state.reason || "Repository cannot be fast-forward updated safely",
      state,
    };
  }

  if (!state.updateAvailable) {
    return {
      ok: true,
      updated: false,
      previousCommit: state.currentCommit,
      currentCommit: state.currentCommit,
      commitsApplied: 0,
      state,
    };
  }

  if (!state.canAutoUpdate || !isSafeRefPart(state.upstream)) {
    return {
      ok: false,
      updated: false,
      error: state.reason || "Repository cannot be fast-forward updated safely",
      state,
    };
  }

  const mergeRes = await runGit(
    repoDir,
    ["merge", "--ff-only", state.upstream],
    timeoutMs
  );
  if (!mergeRes.ok) {
    return {
      ok: false,
      updated: false,
      error: mergeRes.stderr.split("\n")[0] || "git merge --ff-only failed",
      state,
    };
  }

  const newHead = await runGit(repoDir, ["rev-parse", "--short", "HEAD"], 4000);
  const currentCommit = newHead.ok && newHead.stdout ? newHead.stdout : state.remoteCommit;

  return {
    ok: true,
    updated: true,
    previousCommit: state.currentCommit,
    currentCommit,
    commitsApplied: state.behind,
    commits: state.commits,
    state: {
      ...state,
      status: "up_to_date",
      currentCommit,
      behind: 0,
      updateAvailable: false,
      canAutoUpdate: false,
      commits: [],
      checkedAt: new Date().toISOString(),
    },
  };
}

/**
 * Apply a fast-forward-only update from upstream. Refuses if tree is dirty or diverged.
 */
export async function applyUpdate(repoDir = DEFAULT_REPO_DIR, opts = {}) {
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 15000;
  const state = await checkForUpdates(repoDir, {
    timeoutMs,
    fetch: opts.fetch !== false,
    ignoreDisabled: Boolean(opts.ignoreDisabled),
    env: opts.env,
  });
  return applyCheckedUpdate(repoDir, state, timeoutMs);
}

/**
 * Best-effort silent fast-forward update on app startup (strictly bounded timeout).
 * Never throws and never delays launch when offline or dirty.
 */
export async function autoUpdateIfClean(repoDir = DEFAULT_REPO_DIR, opts = {}) {
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 3500;
  try {
    if (!isAutoUpdateEnabled(opts.env || process.env)) {
      return { ok: true, updated: false, skipped: "disabled" };
    }
    const state = await checkForUpdates(repoDir, {
      timeoutMs,
      fetch: true,
      skipFetchIfDirty: true,
      env: opts.env,
    });
    if (!state.updateAvailable || !state.canAutoUpdate) {
      return { ok: true, updated: false, state };
    }
    return await applyCheckedUpdate(repoDir, state, Math.max(timeoutMs, 6000));
  } catch (err) {
    return { ok: false, updated: false, error: err?.message || String(err) };
  }
}
