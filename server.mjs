#!/usr/bin/env node
/**
 * Citadel of Agents â€” Local Rick & Morty Antigravity Orchestrator Server
 *
 * Streams live Antigravity conversations, subagents (Mr. Meeseeks), tool calls,
 * focus states, and task step checklists over SSE + JSON REST.
 * Zero external npm dependencies (uses Node 24 built-in http/fs/fetch).
 */

import http from "node:http";
import crypto from "node:crypto";
import fsp from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  checkForUpdates,
  applyUpdate,
  isAutoUpdateEnabled,
  RESTART_EXIT_CODE,
} from "./updater.mjs";
import {
  CODEX_DIR,
  CLAUDE_DIR,
  classifyRoomFromTool,
  formatModelName,
  stripMarkdown,
  cleanTitle,
  loadDismissedState,
  markDismissed,
  unmarkDismissed,
  checkDismissed,
  scanCodexAgents,
  archiveCodexThread,
  deleteCodexThread,
  scanClaudeAgents,
  archiveClaudeSession,
  deleteClaudeSession,
} from "./providers.mjs";
import { readCodex } from "./codex.mjs";
import { withCodex } from "./public/roster.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, "public");
const PUBLIC_DIR_PREFIX =
  process.platform === "win32"
    ? (PUBLIC_DIR + path.sep).toLowerCase()
    : PUBLIC_DIR + path.sep;

const RAW_PORT = Number(process.env.CITADEL_PORT || process.env.PORT || 4242);
const PORT =
  Number.isInteger(RAW_PORT) && RAW_PORT >= 1 && RAW_PORT <= 65535
    ? RAW_PORT
    : 4242;
const ALLOWED_LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const REQUESTED_HOST = String(process.env.CITADEL_HOST || "127.0.0.1").trim();
const HOST = ALLOWED_LOCAL_HOSTS.has(REQUESTED_HOST)
  ? REQUESTED_HOST
  : "127.0.0.1";
if (REQUESTED_HOST && REQUESTED_HOST !== HOST) {
  console.warn(
    `[citadel] Refusing non-loopback CITADEL_HOST "${REQUESTED_HOST}"; binding to ${HOST} instead.`
  );
}
const BRAIN_DIR =
  process.env.ANTIGRAVITY_BRAIN_DIR ||
  path.join(os.homedir(), ".gemini", "antigravity", "brain");
const LS_ADDRESS = process.env.ANTIGRAVITY_LS_ADDRESS || "";
const CSRF_TOKEN = process.env.ANTIGRAVITY_CSRF_TOKEN || "";
const SELF_CONV_ID = process.env.ANTIGRAVITY_CONVERSATION_ID || "";
const DEFAULT_PROJECT_ID = process.env.ANTIGRAVITY_PROJECT_ID || "";

const TAIL_BYTES = 160 * 1024;
const HEAD_BYTES = 8 * 1024;
const FAST_POLL_MS = 1800;
const RPC_POLL_MS = 12000;
const KIDS_POLL_MS = 25000;
const RAW_UPDATE_MIN = Number(process.env.CITADEL_UPDATE_CHECK_MIN || 30);
const UPDATE_CHECK_MS =
  (Number.isFinite(RAW_UPDATE_MIN) && RAW_UPDATE_MIN >= 5 && RAW_UPDATE_MIN <= 1440
    ? RAW_UPDATE_MIN
    : 30) *
  60 *
  1000;
const IS_SUPERVISED = process.env.CITADEL_SUPERVISED === "1";
const SUPERVISOR_PID = Number(process.env.CITADEL_SUPERVISOR_PID || 0);
const RESTART_RETRY = process.env.CITADEL_RESTART_RETRY === "1";
const SERVER_BOOT_ID = crypto.randomUUID();
const RAW_IDLE_HOURS = Number(process.env.CITADEL_IDLE_HOURS || 12);
const IDLE_MAX_AGE_MS =
  (Number.isFinite(RAW_IDLE_HOURS) && RAW_IDLE_HOURS >= 1 && RAW_IDLE_HOURS <= 168
    ? RAW_IDLE_HOURS
    : 12) *
  60 *
  60 *
  1000;
const MAX_HEAD_CACHE = 256;
const MAX_TAIL_CACHE = 160;
const MAX_SSE_CLIENTS = 50;
const MAX_TITLE_LEN = 120;
const MAX_PROMPT_LEN = 16000;
const ALLOWED_MODEL_TIERS = new Set(["pro", "flash", "flash_lite", "inherit"]);
const UUID_RE = /^[0-9a-f-]{36}$/i;
const AGENT_ID_RE = /^(?:(codex|claude):)?([0-9a-zA-Z_-]{6,160})$/;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

// Cache static head metadata per conversation (first prompt, parent sender)
const headCache = new Map();
// Cache parsed tail state keyed by `${id}:${mtimeMs}:${size}`
const tailCache = new Map();
// Cached ConversationService data
const rpcCache = {
  connected: false,
  lastSyncAt: 0,
  lastError: null,
  topConversations: [],
  archivedIds: new Set(),
  childrenByParent: new Map(),
};

// Live SSE subscribers ({ res, cleanup })
const sseClients = new Set();
let latestSnapshot = null;
let latestSnapshotJson = "";
let latestEligibleAgents = [];
let rpcSyncInFlight = false;
let kidsSyncLastAt = 0;
let pollPromise = null;
let pollPending = false;
let fastPollTimer = null;
let rpcPollTimer = null;
let updatePollTimer = null;
let updateStartupTimer = null;
let updateCheckPromise = null;
let updateApplyInFlight = false;
let serverRestarting = false;
let latestUpdateState = {
  supported: false,
  enabled: isAutoUpdateEnabled(),
  status: isAutoUpdateEnabled() ? "checking" : "disabled",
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
  checkedAt: null,
};

async function rpcCall(method, body = {}) {
  if (!LS_ADDRESS || !CSRF_TOKEN) {
    throw new Error("ANTIGRAVITY_LS_ADDRESS or ANTIGRAVITY_CSRF_TOKEN not set");
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(
      `http://${LS_ADDRESS}/product.v1.ConversationService/${method}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Connect-Protocol-Version": "1",
          "x-antigravity-csrf-token": CSRF_TOKEN,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      }
    );
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`RPC ${method} HTTP ${res.status}: ${txt.slice(0, 180)}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

function unquoteArg(val) {
  if (typeof val !== "string") return val;
  const trimmed = val.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

function formatToolLabel(tc) {
  if (!tc || !tc.name) return "";
  const name = tc.name;
  const args = tc.args || {};
  if (name === "run_command") {
    const summary = unquoteArg(args.toolSummary);
    if (summary) return `Terminal: ${summary}`;
    const cmd = String(unquoteArg(args.CommandLine) || "").split("\n")[0];
    return `Terminal: ${cmd.slice(0, 48)}`;
  }
  if (name === "edit_file" || name === "write_file") {
    const p = String(unquoteArg(args.Path) || "");
    const base = p ? path.basename(p) : "file";
    return `${name === "write_file" ? "Writing" : "Editing"} ${base}`;
  }
  if (name === "read_file") {
    const p = String(unquoteArg(args.Path) || "");
    const base = p ? path.basename(p) : "file";
    return `Reading ${base}`;
  }
  if (name === "invoke_subagent") {
    const role = unquoteArg(args.Role) || unquoteArg(args.TypeName) || "subagent";
    return `Summoning Meeseeks: ${role}`;
  }
  if (name === "manage_subagents") {
    return `Managing subagents (${unquoteArg(args.Action) || "list"})`;
  }
  if (name === "send_message") {
    return "Messaging peer agent";
  }
  if (name === "search_web") {
    const q = unquoteArg(args.query) || "";
    return `Interdimensional search: ${String(q).slice(0, 40)}`;
  }
  if (name === "update_focus") {
    return String(unquoteArg(args.focus) || "Shifting focus");
  }
  if (name === "update_steps") {
    return "Updating mission checklist";
  }
  return name.replace(/_/g, " ");
}

async function readChunk(filePath, start, length) {
  const fh = await fsp.open(filePath, "r");
  try {
    const buf = Buffer.alloc(length);
    const { bytesRead } = await fh.read(buf, 0, length, start);
    return buf.subarray(0, bytesRead).toString("utf8");
  } finally {
    await fh.close();
  }
}

function extractRoleHint(text) {
  const match = text.match(/You are (?:a |an )?([^.\n\\]{4,88})/i);
  if (!match) return null;
  const cleaned = stripMarkdown(match[1])
    .replace(
      /^(?:(?:fresh|new|independent|thorough|zero-memory|strict|harsh)[,\s-]+)+/i,
      ""
    )
    .replace(
      /\s+(?:performing|running|doing|inspecting|checking|reviewing|evaluating|that|who)\b[\s\S]*$/i,
      ""
    )
    .trim();
  return cleaned.length >= 4 ? cleaned.slice(0, 44) : null;
}

function setBoundedCache(map, key, value, maxSize) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    map.delete(oldestKey);
  }
}

async function parseTranscriptHead(id, filePath) {
  if (headCache.has(id)) {
    const hit = headCache.get(id);
    // Refresh LRU recency
    headCache.delete(id);
    headCache.set(id, hit);
    return hit;
  }
  try {
    const text = await readChunk(filePath, 0, HEAD_BYTES);
    const firstLine = text.split("\n")[0];
    let parentId = null;
    let roleHint = null;
    let firstPrompt = null;
    if (firstLine) {
      try {
        const entry = JSON.parse(firstLine);
        const content = String(entry.content || "");
        const senderMatch = content.match(/sender=([0-9a-f-]{36})/i);
        if (senderMatch) parentId = senderMatch[1];

        const userReqMatch = content.match(
          /<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/
        );
        if (userReqMatch) {
          firstPrompt = stripMarkdown(userReqMatch[1]).slice(0, 180);
        } else {
          const msgMatch = content.match(/content=([\s\S]{10,240})/);
          if (msgMatch) {
            firstPrompt = stripMarkdown(msgMatch[1]).slice(0, 160);
          }
        }
        if (firstPrompt) {
          roleHint = extractRoleHint(firstPrompt);
          if (!roleHint && /open http:\/\/|in the browser|webview/i.test(firstPrompt)) {
            roleHint = "Browser QA Drone";
          } else if (!roleHint && /code review|review.*diff|independent.*review/i.test(firstPrompt)) {
            roleHint = "Code Review Meeseeks";
          }
        }
      } catch {
        // Incomplete JSON on long first line; regex fallback on raw text
        const senderMatch = text.match(/sender=([0-9a-f-]{36})/i);
        if (senderMatch) parentId = senderMatch[1];
        roleHint = extractRoleHint(text);
      }
    }
    const meta = { parentId, roleHint, firstPrompt };
    setBoundedCache(headCache, id, meta, MAX_HEAD_CACHE);
    return meta;
  } catch {
    return { parentId: null, roleHint: null, firstPrompt: null };
  }
}

async function parseTranscriptTail(id, filePath, stat) {
  const cacheKey = `${id}:${stat.mtimeMs}:${stat.size}`;
  if (tailCache.has(cacheKey)) return tailCache.get(cacheKey);

  const readStart = Math.max(0, stat.size - TAIL_BYTES);
  const readLen = Math.min(stat.size, TAIL_BYTES);
  const raw = await readChunk(filePath, readStart, readLen);
  const lines = raw.split("\n");
  // Drop potentially truncated first line if we seeked mid-file
  if (readStart > 0 && lines.length > 1) lines.shift();

  let model = null;
  let focus = null;
  let steps = [];
  let lastTool = null;
  let lastToolLabel = null;
  let lastStatus = "DONE";
  let lastThinking = null;
  let lastStepIndex = 0;
  let lastTimestamp = null;
  let recentInputTokens = 0;
  let recentOutputTokens = 0;
  let recentCacheTokens = 0;
  let runningBgTasks = 0;
  const recentEvents = [];
  const subagentRoles = new Map();

  for (const line of lines) {
    if (!line || !line.startsWith("{")) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    if (typeof obj.step_index === "number") {
      lastStepIndex = Math.max(lastStepIndex, obj.step_index);
    }
    if (obj.created_at) lastTimestamp = obj.created_at;
    if (obj.status) lastStatus = obj.status;
    if (obj.model) model = obj.model;
    if (obj.input_tokens) recentInputTokens += Number(obj.input_tokens) || 0;
    if (obj.output_tokens) recentOutputTokens += Number(obj.output_tokens) || 0;
    if (obj.cache_read_tokens)
      recentCacheTokens += Number(obj.cache_read_tokens) || 0;

    if (obj.thinking && typeof obj.thinking === "string") {
      const cleaned = obj.thinking.replace(/\s+/g, " ").trim();
      if (cleaned.length > 8) lastThinking = cleaned.slice(0, 180);
    }

    if (obj.status === "RUNNING") {
      runningBgTasks += 1;
    }

    if (Array.isArray(obj.tool_calls)) {
      for (const tc of obj.tool_calls) {
        if (!tc || !tc.name) continue;
        if (tc.name === "update_focus" && tc.args?.focus) {
          focus = String(unquoteArg(tc.args.focus));
        } else if (tc.name === "update_steps" && tc.args?.steps) {
          const parsedSteps = unquoteArg(tc.args.steps);
          if (Array.isArray(parsedSteps)) {
            steps = parsedSteps
              .filter((s) => s && s.title)
              .map((s) => ({
                title: String(s.title),
                status: String(s.status || "pending"),
              }));
          }
        } else {
          lastTool = tc.name;
          lastToolLabel = formatToolLabel(tc);
        }

        if (tc.name === "invoke_subagent" && tc.args) {
          const role = unquoteArg(tc.args.Role);
          const typeName = unquoteArg(tc.args.TypeName);
          if (role) {
            subagentRoles.set(String(role), {
              role: String(role),
              typeName: String(typeName || "subagent"),
              at: obj.created_at || null,
            });
          }
        }

        const label = formatToolLabel(tc);
        if (label) {
          recentEvents.push({
            at: obj.created_at || null,
            tool: tc.name,
            label,
            step: obj.step_index ?? null,
          });
        }
      }
    }

    if (obj.status === "ERROR" && obj.error) {
      recentEvents.push({
        at: obj.created_at || null,
        tool: "error",
        label: `Error: ${String(obj.error).slice(0, 80)}`,
        step: obj.step_index ?? null,
        isError: true,
      });
    }
  }

  const parsed = {
    model,
    modelDisplay: formatModelName(model),
    focus,
    steps,
    lastTool,
    lastToolLabel,
    lastStatus,
    lastThinking,
    lastStepIndex,
    lastTimestamp,
    tokens: {
      input: recentInputTokens,
      output: recentOutputTokens,
      cache: recentCacheTokens,
      total: recentInputTokens + recentOutputTokens,
    },
    runningBgTasks,
    recentEvents: recentEvents.slice(-14).reverse(),
    subagentRoleHints: Array.from(subagentRoles.values()),
    fileMtimeMs: stat.mtimeMs,
    fileSizeBytes: stat.size,
  };

  // Prune old cache entries for this conversation and enforce global cap
  for (const k of tailCache.keys()) {
    if (k.startsWith(`${id}:`)) tailCache.delete(k);
  }
  setBoundedCache(tailCache, cacheKey, parsed, MAX_TAIL_CACHE);
  return parsed;
}

async function scanRecentBrainDirs(limit = 36) {
  try {
    const entries = await fsp.readdir(BRAIN_DIR, { withFileTypes: true });
    const stats = [];
    await Promise.all(
      entries
        .filter((e) => e.isDirectory() && /^[0-9a-f-]{36}$/i.test(e.name))
        .map(async (e) => {
          const tpath = path.join(
            BRAIN_DIR,
            e.name,
            ".system_generated",
            "logs",
            "transcript.jsonl"
          );
          try {
            const st = await fsp.stat(tpath);
            stats.push({ id: e.name, tpath, stat: st });
          } catch {
            // No transcript yet
          }
        })
    );
    stats.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);
    return stats.slice(0, limit);
  } catch {
    return [];
  }
}

async function refreshRpcCache() {
  if (rpcSyncInFlight) return;
  if (!LS_ADDRESS || !CSRF_TOKEN) {
    rpcCache.connected = false;
    rpcCache.lastError = "ConversationService credentials not provided in env";
    return;
  }
  rpcSyncInFlight = true;
  try {
    const topRes = await rpcCall("ListConversations", {
      pageSize: 60,
      includeArchived: true,
    });
    const allTop = Array.isArray(topRes.conversations)
      ? topRes.conversations
      : [];
    const archivedIds = new Set();
    const topList = [];
    for (const c of allTop) {
      if (c?.annotations?.archived) {
        archivedIds.add(c.id);
      } else {
        topList.push(c);
      }
    }
    rpcCache.archivedIds = archivedIds;
    rpcCache.topConversations = topList;
    rpcCache.connected = true;
    rpcCache.lastSyncAt = Date.now();
    rpcCache.lastError = null;

    // Prune stale parents that are no longer in topList
    const activeParentIds = new Set(topList.map((c) => c.id));
    for (const parentId of rpcCache.childrenByParent.keys()) {
      if (!activeParentIds.has(parentId)) {
        rpcCache.childrenByParent.delete(parentId);
      }
    }

    // Periodically fetch child subagents for currently running or recently updated top chats
    const now = Date.now();
    if (now - kidsSyncLastAt > KIDS_POLL_MS) {
      kidsSyncLastAt = now;
      const interesting = topList
        .filter((c) => {
          if (c.state?.runState === "RUN_STATE_RUNNING") return true;
          const upd = Date.parse(c.state?.updateTime || 0);
          return now - upd < 2 * 60 * 60 * 1000;
        })
        .slice(0, 8);

      // Replace the child lists as a unit. Failed requests and parents that
      // left the poll set must not retain stale running workers.
      const refreshed = new Map();
      await Promise.all(interesting.map(async (parent) => {
        try {
          const kidsRes = await rpcCall("ListConversations", {
            parentConversationId: parent.id,
            pageSize: 16,
            includeArchived: true,
          });
          if (Array.isArray(kidsRes.conversations)) {
            const activeKids = [];
            for (const k of kidsRes.conversations) {
              if (k?.annotations?.archived) {
                rpcCache.archivedIds.add(k.id);
              } else {
                activeKids.push(k);
              }
            }
            refreshed.set(parent.id, activeKids);
          }
        } catch {
          // Fall back to the recent local transcript for this parent.
        }
      }));
      rpcCache.childrenByParent = refreshed;
    }
  } catch (err) {
    rpcCache.connected = false;
    rpcCache.topConversations = [];
    rpcCache.childrenByParent.clear();
    kidsSyncLastAt = 0;
    rpcCache.lastError = err.message || String(err);
  } finally {
    rpcSyncInFlight = false;
  }
}

async function buildSnapshot() {
  const now = Date.now();
  const [recentDisk, codexScan, claudeScan] = await Promise.all([
    scanRecentBrainDirs(42),
    scanCodexAgents(now),
    scanClaudeAgents(now),
  ]);
  const diskById = new Map(recentDisk.map((d) => [d.id, d]));

  // Build unified set of Antigravity conversation IDs (from RPC + recent disk)
  const rpcById = new Map();
  const parentMap = new Map();

  for (const c of rpcCache.topConversations) {
    rpcById.set(c.id, c);
  }
  for (const [parentId, kids] of rpcCache.childrenByParent.entries()) {
    for (const k of kids) {
      rpcById.set(k.id, k);
      parentMap.set(k.id, parentId);
    }
  }

  // Ensure every RPC top conversation and active child gets its transcript parsed if present
  const idsToInspect = new Set([...rpcById.keys(), ...diskById.keys()]);

  const agents = [...codexScan.agents, ...claudeScan.agents];
  const globalFeed = [...codexScan.feed, ...claudeScan.feed];

  await Promise.all(
    Array.from(idsToInspect).map(async (id) => {
      if (rpcCache.archivedIds.has(id)) return;

      const rpc = rpcById.get(id) || null;
      let disk = diskById.get(id) || null;

      if (!disk && UUID_RE.test(id)) {
        const tpath = path.join(
          BRAIN_DIR,
          id,
          ".system_generated",
          "logs",
          "transcript.jsonl"
        );
        try {
          const st = await fsp.stat(tpath);
          disk = { id, tpath, stat: st };
        } catch {
          disk = null;
        }
      }

      let head = { parentId: null, roleHint: null, firstPrompt: null };
      let tail = null;
      if (disk) {
        [head, tail] = await Promise.all([
          parseTranscriptHead(id, disk.tpath),
          parseTranscriptTail(id, disk.tpath, disk.stat),
        ]);
      }

      const parentId =
        rpc?.metadata?.parentConversationId ||
        parentMap.get(id) ||
        head.parentId ||
        null;
      const isSubagent = Boolean(parentId);

      // Determine runState: authoritative from RPC if available, else infer from transcript freshness (<25s)
      let runState = rpc?.state?.runState || "RUN_STATE_IDLE";
      const fileAgeMs = disk ? now - disk.stat.mtimeMs : Infinity;
      if (!rpc && fileAgeMs < 25000) {
        runState = "RUN_STATE_RUNNING";
      } else if (
        rpc &&
        runState === "RUN_STATE_IDLE" &&
        fileAgeMs < 8000 &&
        tail?.lastStatus === "RUNNING"
      ) {
        runState = "RUN_STATE_RUNNING";
      }

      const isRunning = runState === "RUN_STATE_RUNNING";
      const updateMs = Math.max(
        Date.parse(rpc?.state?.updateTime || 0) || 0,
        disk?.stat?.mtimeMs || 0
      );

      if (checkDismissed("antigravity", id, isRunning, updateMs)) {
        return;
      }

      // Keep idle Antigravity subagents visible for 24h so users can inspect & manually kill them
      if (isSubagent && !isRunning && now - updateMs > 24 * 60 * 60 * 1000) {
        return;
      }

      const rawTitle =
        rpc?.annotations?.title ||
        (isSubagent && head.roleHint ? head.roleHint : null) ||
        rpc?.state?.summary ||
        head.firstPrompt ||
        null;

      const title = cleanTitle(rawTitle, id);
      const room = classifyRoomFromTool(
        tail?.lastTool,
        tail?.lastStatus,
        runState
      );

      const bubbleText =
        runState === "RUN_STATE_RUNNING"
          ? tail?.focus || tail?.lastToolLabel || "Calculating portal math..."
          : runState === "RUN_STATE_CANCELLING"
            ? "Aw jeez! Aborting portal!"
            : "Chilling at Blips & Chitz";

      const stepsTotal = tail?.steps?.length || 0;
      const stepsDone =
        tail?.steps?.filter((s) => s.status === "done").length || 0;

      const canActOnIdle = !isRunning && runState !== "RUN_STATE_CANCELLING";

      const agent = {
        id,
        rawId: id,
        provider: "antigravity",
        providerLabel: "Gemini",
        isSelf: id === SELF_CONV_ID,
        isSubagent,
        parentId,
        title,
        summary: rpc?.state?.summary || head.firstPrompt || "",
        runState,
        isRunning,
        canArchive: canActOnIdle,
        canDelete: canActOnIdle && rpcCache.connected,
        room,
        bubbleText: String(bubbleText || "").slice(0, 72),
        focus: tail?.focus || null,
        lastTool: tail?.lastTool || null,
        lastToolLabel: tail?.lastToolLabel || null,
        lastThinking: tail?.lastThinking || null,
        model: tail?.model || null,
        modelDisplay: tail?.modelDisplay || "Antigravity Agent",
        steps: tail?.steps || [],
        stepsDone,
        stepsTotal,
        stepCount: tail?.lastStepIndex || 0,
        runningBgTasks: tail?.runningBgTasks || 0,
        tokens: tail?.tokens || { input: 0, output: 0, cache: 0, total: 0 },
        pinned: Boolean(rpc?.annotations?.pinned),
        starred: Boolean(rpc?.annotations?.starred),
        tags: Array.from(
          new Set([
            ...(rpc?.metadata?.tags || []),
            ...(rpc?.annotations?.tags || []),
          ])
        ),
        createTime: rpc?.metadata?.createTime || null,
        updateTime: updateMs ? new Date(updateMs).toISOString() : null,
        updateMs,
        recentEvents: tail?.recentEvents || [],
        subagentIds: [],
      };

      agents.push(agent);

      for (const ev of (tail?.recentEvents || []).slice(0, 4)) {
        globalFeed.push({
          agentId: id,
          agentTitle: title,
          provider: "antigravity",
          providerLabel: "Gemini",
          isSubagent,
          at: ev.at || agent.updateTime,
          tool: ev.tool,
          label: ev.label,
          isError: Boolean(ev.isError),
        });
      }
    })
  );

  // Link subagents onto parent agents; if any child subagent is actively running,
  // keep the parent protected as active in Portal Nexus so it cannot be archived/killed while waiting.
  const byId = new Map(agents.map((a) => [a.id, a]));
  for (const a of agents) {
    if (a.isSubagent && a.parentId && byId.has(a.parentId)) {
      const parent = byId.get(a.parentId);
      parent.subagentIds.push(a.id);
      if (a.isRunning && !parent.isRunning) {
        parent.isRunning = true;
        parent.runState = "RUN_STATE_RUNNING";
        parent.status = "Waiting";
        parent.canArchive = false;
        parent.canDelete = false;
        parent.room = "portal_nexus";
        parent.bubbleText = "Coordinating active subagents...";
      }
    }
  }

  // Sort: running first, main before subagents, pinned, then most recently updated
  agents.sort((a, b) => {
    if (a.isRunning !== b.isRunning) return a.isRunning ? -1 : 1;
    if (a.isSubagent !== b.isSubagent) return a.isSubagent ? 1 : -1;
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return (b.updateMs || 0) - (a.updateMs || 0);
  });

  // Filter out ancient historical idle sessions (> IDLE_MAX_AGE_MS, default 12h)
  // so killing or archiving an idle agent never backfills with weeks-old chat history.
  const eligibleAgents = agents.filter(
    (a) => a.isRunning || now - (a.updateMs || 0) <= IDLE_MAX_AGE_MS
  );
  latestEligibleAgents = eligibleAgents;

  // Balanced multi-provider visibility within the active/recent window:
  // - All running agents across all providers (never dropped)
  // - Up to 4 recent idle main agents per provider (max 12 total)
  // - Up to 3 recent idle subagents per provider (max 6 total)
  const runningAgents = eligibleAgents.filter((a) => a.isRunning);
  const idleMain = [];
  const idleMainCounts = { antigravity: 0, codex: 0, claude: 0 };
  for (const a of eligibleAgents) {
    if (a.isRunning || a.isSubagent) continue;
    const p = a.provider || "antigravity";
    if ((idleMainCounts[p] || 0) >= 4) continue;
    idleMainCounts[p] = (idleMainCounts[p] || 0) + 1;
    idleMain.push(a);
    if (idleMain.length >= 12) break;
  }

  const idleSubs = [];
  const idleSubCounts = { antigravity: 0, codex: 0, claude: 0 };
  for (const a of eligibleAgents) {
    if (a.isRunning || !a.isSubagent) continue;
    const p = a.provider || "antigravity";
    if ((idleSubCounts[p] || 0) >= 3) continue;
    idleSubCounts[p] = (idleSubCounts[p] || 0) + 1;
    idleSubs.push(a);
    if (idleSubs.length >= 6) break;
  }

  const visibleMap = new Map();
  for (const a of [...runningAgents, ...idleMain, ...idleSubs]) {
    visibleMap.set(a.id, a);
  }
  const visibleAgents = Array.from(visibleMap.values());

  globalFeed.sort((a, b) => (Date.parse(b.at || 0) || 0) - (Date.parse(a.at || 0) || 0));

  const mainAgents = visibleAgents.filter((a) => !a.isSubagent);
  const subAgents = visibleAgents.filter((a) => a.isSubagent);
  const runningMain = mainAgents.filter((a) => a.isRunning).length;
  const runningSubs = subAgents.filter((a) => a.isRunning).length;
  const idleTotal = visibleAgents.filter((a) => !a.isRunning).length;
  const totalRecentTokens = visibleAgents.reduce(
    (sum, a) => sum + (a.tokens?.total || 0),
    0
  );

  const countByProvider = (prov) => {
    const list = visibleAgents.filter((a) => a.provider === prov);
    const running = list.filter((a) => a.isRunning).length;
    return { total: list.length, running, idle: list.length - running };
  };

  return {
    serverTime: new Date(now).toISOString(),
    dimension: "C-137",
    update: latestUpdateState,
    rpcConnected: rpcCache.connected,
    rpcLastSyncAt: rpcCache.lastSyncAt,
    rpcError: rpcCache.lastError,
    selfConversationId: SELF_CONV_ID,
    defaultProjectId: DEFAULT_PROJECT_ID,
    codex: {
      connected: codexScan.connected,
      sampledAt: now,
    },
    providers: {
      antigravity: {
        label: "Gemini",
        detected: true,
        connected: rpcCache.connected,
        ...countByProvider("antigravity"),
      },
      codex: {
        label: "Codex",
        detected: codexScan.detected,
        connected: codexScan.connected,
        ...countByProvider("codex"),
      },
      claude: {
        label: "Claude",
        detected: claudeScan.detected,
        connected: claudeScan.detected,
        ...countByProvider("claude"),
      },
    },
    stats: {
      totalAgents: visibleAgents.length,
      mainChats: mainAgents.length,
      meeseeksCount: subAgents.length,
      runningTotal: runningMain + runningSubs,
      runningMain,
      runningMeeseeks: runningSubs,
      idleTotal,
      totalRecentTokens,
      microverseLoadPct: Math.min(100, (runningMain + runningSubs) * 18 + (runningMain > 0 ? 12 : 4)),
    },
    agents: visibleAgents,
    feed: globalFeed.slice(0, 40),
  };
}

function broadcastSnapshot(snap) {
  const json = JSON.stringify(snap);
  latestSnapshot = snap;
  if (json === latestSnapshotJson) return;
  latestSnapshotJson = json;
  const payload = `event: snapshot\ndata: ${json}\n\n`;
  for (const client of sseClients) {
    if (client.res.destroyed || client.res.writableEnded) {
      client.cleanup();
      continue;
    }
    try {
      client.res.write(payload);
    } catch {
      client.cleanup();
    }
  }
}

async function pollFast() {
  if (pollPromise) {
    pollPending = true;
    await pollPromise;
    return latestSnapshot;
  }
  pollPromise = (async () => {
    try {
      do {
        pollPending = false;
        const snap = await buildSnapshot();
        broadcastSnapshot(snap.codex ? snap : withCodex(snap, readCodex(CODEX_DIR)));
      } while (pollPending);
    } catch (err) {
      console.error("[citadel] pollFast error:", err.message);
    } finally {
      pollPromise = null;
    }
  })();
  await pollPromise;
  return latestSnapshot;
}

function triggerRefresh() {
  refreshRpcCache()
    .then(() => pollFast())
    .catch((err) => console.error("[citadel] refresh error:", err.message));
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}

async function refreshUpdateStatus(force = false) {
  if (serverRestarting || updateApplyInFlight) return latestUpdateState;
  if (updateCheckPromise) return await updateCheckPromise;
  if (!force && !isAutoUpdateEnabled()) {
    latestUpdateState = {
      ...latestUpdateState,
      enabled: false,
      status: "disabled",
      updateAvailable: false,
      canAutoUpdate: false,
    };
    return latestUpdateState;
  }
  updateCheckPromise = (async () => {
    try {
      latestUpdateState = await checkForUpdates(__dirname, {
        timeoutMs: 12000,
        fetch: true,
        ignoreDisabled: force,
      });
      if (latestSnapshot && !serverRestarting) {
        broadcastSnapshot({ ...latestSnapshot, update: latestUpdateState });
      }
      return latestUpdateState;
    } catch (err) {
      console.error("[citadel] update check error:", err.message);
      return latestUpdateState;
    } finally {
      updateCheckPromise = null;
    }
  })();
  return await updateCheckPromise;
}

let restartScheduled = false;
function scheduleServerRestart() {
  if (restartScheduled) return;
  restartScheduled = true;
  serverRestarting = true;
  if (fastPollTimer) { clearInterval(fastPollTimer); fastPollTimer = null; }
  if (rpcPollTimer) { clearInterval(rpcPollTimer); rpcPollTimer = null; }
  if (updatePollTimer) { clearInterval(updatePollTimer); updatePollTimer = null; }
  if (updateStartupTimer) { clearTimeout(updateStartupTimer); updateStartupTimer = null; }

  setTimeout(() => {
    for (const client of Array.from(sseClients)) {
      client.cleanup();
    }
    let finished = false;
    let forceTimer = null;
    const finishExit = () => {
      if (finished) return;
      finished = true;
      if (forceTimer) {
        clearTimeout(forceTimer);
        forceTimer = null;
      }
      const hasLiveSupervisor =
        IS_SUPERVISED && (!SUPERVISOR_PID || isProcessAlive(SUPERVISOR_PID));
      if (hasLiveSupervisor) {
        process.exit(RESTART_EXIT_CODE);
      } else {
        try {
          const childEnv = {
            ...process.env,
            CITADEL_HOST: HOST,
            CITADEL_PORT: String(PORT),
            CITADEL_RESTART_RETRY: "1",
          };
          delete childEnv.CITADEL_SUPERVISED;
          delete childEnv.CITADEL_SUPERVISOR_PID;
          const child = spawn(process.execPath, [__filename], {
            cwd: __dirname,
            env: childEnv,
            detached: true,
            stdio: "ignore",
            windowsHide: true,
          });
          child.unref();
        } catch (err) {
          console.error("[citadel] Failed to respawn server:", err.message);
        }
        process.exit(0);
      }
    };
    server.close(finishExit);
    if (typeof server.closeIdleConnections === "function") {
      server.closeIdleConnections();
    }
    forceTimer = setTimeout(() => {
      if (typeof server.closeAllConnections === "function") {
        server.closeAllConnections();
      }
      finishExit();
    }, 1500);
    forceTimer.unref();
  }, 160);
}

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function isAllowedLocalHostHeader(hostHeader) {
  if (!hostHeader) return true;
  const raw = String(hostHeader).trim().toLowerCase();
  return (
    raw === `127.0.0.1:${PORT}` ||
    raw === `localhost:${PORT}` ||
    raw === `[::1]:${PORT}` ||
    raw === "127.0.0.1" ||
    raw === "localhost" ||
    raw === "[::1]"
  );
}

function isAllowedOrigin(originHeader) {
  if (!originHeader) return true; // non-browser / same-origin clients without Origin
  try {
    const u = new URL(originHeader);
    if (u.protocol !== "http:") return false;
    const port = u.port || "80";
    return (
      Number(port) === PORT &&
      (u.hostname === "127.0.0.1" ||
        u.hostname === "localhost" ||
        u.hostname === "[::1]" ||
        u.hostname === "::1")
    );
  } catch {
    return false;
  }
}

function isAllowedPostRequest(req) {
  const secFetchSite = String(req.headers["sec-fetch-site"] || "")
    .trim()
    .toLowerCase();
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }
  const originHeader = req.headers.origin;
  if (originHeader) {
    return isAllowedOrigin(originHeader);
  }
  const refererHeader = req.headers.referer;
  if (refererHeader) {
    return isAllowedOrigin(refererHeader);
  }
  return true;
}

function sanitizeControlChars(str) {
  return String(str).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

async function readJsonBody(req) {
  const ct = String(req.headers["content-type"] || "").toLowerCase();
  if (!ct.includes("application/json")) {
    throw createHttpError(415, "Content-Type must be application/json");
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 256 * 1024) {
      throw createHttpError(413, "Request body too large");
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw createHttpError(400, "Invalid JSON body");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw createHttpError(400, "JSON body must be an object");
  }
  return parsed;
}

function sendJson(res, statusCode, data, extraHeaders = null) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...(extraHeaders || {}),
  });
  res.end(body);
}

async function serveStatic(reqPath, res) {
  let rel = reqPath === "/" ? "/index.html" : reqPath;
  try {
    rel = decodeURIComponent(rel).split("?")[0];
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }
  if (rel.includes("\0")) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }
  const normalizedRel = rel.replace(/\\/g, "/");
  const resolved = path.resolve(PUBLIC_DIR, `.${normalizedRel}`);
  const relFromPublic = path.relative(PUBLIC_DIR, resolved);
  const resolvedCheck =
    process.platform === "win32" ? resolved.toLowerCase() : resolved;
  const insidePublic =
    !relFromPublic.startsWith("..") &&
    !path.isAbsolute(relFromPublic) &&
    resolvedCheck.startsWith(PUBLIC_DIR_PREFIX);

  if (!insidePublic) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }
  try {
    const st = await fsp.stat(resolved);
    if (!st.isFile()) throw new Error("Not file");
    const ext = path.extname(resolved).toLowerCase();
    const content = await fsp.readFile(resolved);
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=60",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(content);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 - Dimension Not Found");
  }
}

function removeAntigravityFromRpcCache(rawId, markArchived = false) {
  if (markArchived) {
    rpcCache.archivedIds.add(rawId);
  }
  rpcCache.topConversations = rpcCache.topConversations.filter(
    (c) => c.id !== rawId
  );
  rpcCache.childrenByParent.delete(rawId);
  for (const [parentId, kids] of rpcCache.childrenByParent.entries()) {
    const filtered = kids.filter((k) => k.id !== rawId);
    if (filtered.length !== kids.length) {
      rpcCache.childrenByParent.set(parentId, filtered);
    }
  }
}

async function isAntigravityAgentRunning(rawId, now = Date.now()) {
  if (!rawId) return false;
  let rpcChecked = false;
  if (rpcCache.connected) {
    try {
      const res = await rpcCall("GetConversation", { conversationId: rawId });
      const conv = res?.conversation || res;
      const rs = conv?.state?.runState;
      rpcChecked = true;
      if (rs === "RUN_STATE_RUNNING" || rs === "RUN_STATE_CANCELLING") {
        return true;
      }
    } catch {
      // Conversation may be disk-only or already removed in LS; fall back to transcript check
    }
  }
  if (UUID_RE.test(rawId)) {
    const tpath = path.join(
      BRAIN_DIR,
      rawId,
      ".system_generated",
      "logs",
      "transcript.jsonl"
    );
    try {
      const st = await fsp.stat(tpath);
      const fileAgeMs = now - st.mtimeMs;
      if (!rpcChecked && fileAgeMs < 25000) {
        return true;
      }
      if (fileAgeMs < 8000) {
        const tail = await parseTranscriptTail(rawId, tpath, st);
        if (tail?.lastStatus === "RUNNING") {
          return true;
        }
      }
    } catch {
      // No transcript on disk
    }
  }
  return false;
}

async function archiveIdleAgent(agent) {
  const rawId = agent.rawId || agent.id;
  if (agent.provider === "codex") {
    return await archiveCodexThread(rawId);
  }
  if (agent.provider === "claude") {
    return await archiveClaudeSession(rawId);
  }
  // Default: Antigravity / Gemini â€” live TOCTOU check before mutating
  if (await isAntigravityAgentRunning(rawId)) {
    throw createHttpError(
      409,
      "Cannot archive an active agent â€” wait until it is idle."
    );
  }
  if (rpcCache.connected) {
    try {
      await rpcCall("UpdateConversation", {
        conversationId: rawId,
        annotations: { archived: true },
      });
    } catch {
      // Fall back to local Citadel dismissal if disk-only or already gone in LS
    }
  }
  removeAntigravityFromRpcCache(rawId, true);
  await markDismissed("antigravity", rawId, "archived");
  return { ok: true, action: "archived" };
}

async function deleteIdleAgent(agent) {
  const rawId = agent.rawId || agent.id;
  if (agent.provider === "codex") {
    return await deleteCodexThread(rawId);
  }
  if (agent.provider === "claude") {
    return await deleteClaudeSession(rawId);
  }
  // Default: Antigravity / Gemini â€” live TOCTOU check before deleting
  if (await isAntigravityAgentRunning(rawId)) {
    throw createHttpError(
      409,
      "Cannot delete an active agent â€” wait until it is idle."
    );
  }
  if (!rpcCache.connected) {
    throw createHttpError(
      503,
      "Antigravity ConversationService is offline; cannot permanently delete conversation."
    );
  }
  await rpcCall("DeleteConversation", { conversationId: rawId });
  removeAntigravityFromRpcCache(rawId, true);
  headCache.delete(rawId);
  for (const k of tailCache.keys()) {
    if (k.startsWith(`${rawId}:`)) tailCache.delete(k);
  }
  await markDismissed("antigravity", rawId, "deleted");
  return { ok: true, action: "deleted" };
}

const server = http.createServer(async (req, res) => {
  try {
    if (!isAllowedLocalHostHeader(req.headers.host)) {
      return sendJson(res, 403, { ok: false, error: "Forbidden host" });
    }

    let url;
    try {
      url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
    } catch {
      return sendJson(res, 400, { ok: false, error: "Invalid request URL" });
    }
    const pathname = url.pathname;

    if (req.method === "POST" && !isAllowedPostRequest(req)) {
      return sendJson(res, 403, { ok: false, error: "Forbidden origin" });
    }

    if (req.method === "GET" && pathname === "/api/health") {
      return sendJson(res, 200, {
        ok: true,
        bootId: SERVER_BOOT_ID,
        port: PORT,
        codex: latestSnapshot?.codex || null,
        providers: latestSnapshot?.providers || null,
        update: latestUpdateState,
        rpcConnected: rpcCache.connected,
        rpcError: rpcCache.lastError,
        brainDir: BRAIN_DIR,
        codexDir: CODEX_DIR,
        claudeDir: CLAUDE_DIR,
        sseClients: sseClients.size,
        uptimeSec: Math.round(process.uptime()),
      });
    }

    if (req.method === "GET" && pathname === "/api/state") {
      if (!latestSnapshot) {
        await pollFast();
      }
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(latestSnapshotJson || "{}");
      return;
    }

    if (req.method === "GET" && pathname === "/api/stream") {
      if (sseClients.size >= MAX_SSE_CLIENTS) {
        return sendJson(res, 503, { ok: false, error: "Too many active stream clients" });
      }
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
        "X-Content-Type-Options": "nosniff",
      });
      let cleanedUp = false;
      let heartbeat = null;
      const client = {
        res,
        cleanup() {
          if (cleanedUp) return;
          cleanedUp = true;
          if (heartbeat) {
            clearInterval(heartbeat);
            heartbeat = null;
          }
          sseClients.delete(client);
          if (!res.destroyed && !res.writableEnded) {
            try {
              res.end();
            } catch {
              // ignore
            }
          }
        },
      };
      sseClients.add(client);
      req.on("close", client.cleanup);
      res.on("close", client.cleanup);
      res.on("error", client.cleanup);

      if (latestSnapshotJson) {
        try {
          res.write(`event: snapshot\ndata: ${latestSnapshotJson}\n\n`);
        } catch {
          client.cleanup();
          return;
        }
      }
      heartbeat = setInterval(() => {
        if (res.destroyed || res.writableEnded) {
          client.cleanup();
          return;
        }
        try {
          res.write(`: portal-pulse ${Date.now()}\n\n`);
        } catch {
          client.cleanup();
        }
      }, 15000);
      return;
    }

    if (req.method === "POST" && pathname === "/api/refresh") {
      triggerRefresh();
      return sendJson(res, 202, { ok: true, refreshing: true });
    }

    if (req.method === "POST" && pathname === "/api/update/check") {
      const state = await refreshUpdateStatus(true);
      return sendJson(res, 200, { ok: true, update: state });
    }

    if (req.method === "POST" && pathname === "/api/update/apply") {
      if (serverRestarting || updateApplyInFlight) {
        return sendJson(res, 409, {
          ok: false,
          error: serverRestarting
            ? "Server is restarting"
            : "An update is already in progress",
        });
      }
      updateApplyInFlight = true;
      try {
        if (updateCheckPromise) {
          await updateCheckPromise.catch(() => {});
        }
        const result = await applyUpdate(__dirname, {
          timeoutMs: 15000,
          fetch: true,
          ignoreDisabled: true,
        });
        if (result.state) {
          latestUpdateState = result.state;
        }
        if (!result.ok) {
          if (latestSnapshot) {
            broadcastSnapshot({ ...latestSnapshot, update: latestUpdateState });
          }
          return sendJson(res, 409, {
            ok: false,
            error: result.error || "Unable to apply update",
            update: latestUpdateState,
          });
        }
        if (!result.updated) {
          if (latestSnapshot) {
            broadcastSnapshot({ ...latestSnapshot, update: latestUpdateState });
          }
          return sendJson(res, 200, {
            ok: true,
            updated: false,
            restarting: false,
            currentCommit: result.currentCommit,
            update: latestUpdateState,
          });
        }
        serverRestarting = true;
        console.log(
          `[citadel] Updated ${result.previousCommit} -> ${result.currentCommit} (${result.commitsApplied} commit(s)). Restarting...`
        );
        sendJson(
          res,
          200,
          {
            ok: true,
            updated: true,
            restarting: true,
            bootId: SERVER_BOOT_ID,
            previousCommit: result.previousCommit,
            currentCommit: result.currentCommit,
            commitsApplied: result.commitsApplied,
            update: latestUpdateState,
          },
          { Connection: "close" }
        );
        scheduleServerRestart();
        return;
      } finally {
        if (!serverRestarting) {
          updateApplyInFlight = false;
        }
      }
    }

    if (req.method === "POST" && pathname === "/api/conversations") {
      try {
        const body = await readJsonBody(req);
        if (body.title !== undefined && typeof body.title !== "string") {
          throw createHttpError(400, "title must be a string");
        }
        if (body.prompt !== undefined && typeof body.prompt !== "string") {
          throw createHttpError(400, "prompt must be a string");
        }
        if (body.model !== undefined && typeof body.model !== "string") {
          throw createHttpError(400, "model must be a string");
        }

        const title = sanitizeControlChars(body.title || "").trim();
        const promptText = sanitizeControlChars(body.prompt || "").trim();
        const model = String(body.model || "pro").trim();

        if (title.length > MAX_TITLE_LEN) {
          throw createHttpError(400, `title exceeds ${MAX_TITLE_LEN} characters`);
        }
        if (promptText.length > MAX_PROMPT_LEN) {
          throw createHttpError(400, `prompt exceeds ${MAX_PROMPT_LEN} characters`);
        }
        if (!ALLOWED_MODEL_TIERS.has(model)) {
          throw createHttpError(400, "Unsupported model tier");
        }

        const payload = {
          model,
          tags: ["citadel-orchestrator"],
        };
        if (DEFAULT_PROJECT_ID) payload.projectId = DEFAULT_PROJECT_ID;
        if (title) payload.title = title;
        if (promptText) payload.prompt = [{ text: promptText }];

        const created = await rpcCall("CreateConversation", payload);
        // Trigger immediate sync so the new Rick portals in right away
        triggerRefresh();
        return sendJson(res, 201, { ok: true, conversation: created.conversation || created });
      } catch (err) {
        const code = err.statusCode || 502;
        return sendJson(res, code, { ok: false, error: err.message });
      }
    }

    const agentActionMatch = pathname.match(
      /^\/api\/agents\/([^/]+)\/(archive|delete)$/i
    );
    if (req.method === "POST" && agentActionMatch) {
      try {
        let decodedId;
        try {
          decodedId = decodeURIComponent(agentActionMatch[1]);
        } catch {
          throw createHttpError(400, "Invalid agent ID encoding");
        }
        const action = agentActionMatch[2].toLowerCase();
        if (!AGENT_ID_RE.test(decodedId)) {
          throw createHttpError(400, "Invalid agent ID format");
        }

        if (action === "delete") {
          const body = await readJsonBody(req);
          if (body.confirm !== true) {
            throw createHttpError(
              400,
              "Permanent deletion requires confirm: true"
            );
          }
        }

        if (!latestSnapshot) await pollFast();
        const agent = (latestSnapshot?.agents || []).find(
          (a) => a.id === decodedId
        );
        if (!agent) {
          throw createHttpError(404, "Agent not found in current Citadel roster");
        }
        if (agent.isRunning || agent.runState === "RUN_STATE_CANCELLING") {
          throw createHttpError(
            409,
            "Cannot kill an active agent â€” wait until it is idle."
          );
        }

        const result =
          action === "delete"
            ? await deleteIdleAgent(agent)
            : await archiveIdleAgent(agent);
        const snapshot = await pollFast();
        return sendJson(res, 200, {
          ok: true,
          id: agent.id,
          provider: agent.provider,
          ...result,
          snapshot,
        });
      } catch (err) {
        const code = err.statusCode || 502;
        return sendJson(res, code, { ok: false, error: err.message });
      }
    }

    const updateMatch = pathname.match(/^\/api\/conversations\/([0-9a-f-]{36})\/update$/i);
    if (req.method === "POST" && updateMatch) {
      try {
        const convId = updateMatch[1];
        const body = await readJsonBody(req);
        const annotations = {};

        if (body.title !== undefined) {
          if (typeof body.title !== "string") {
            throw createHttpError(400, "title must be a string");
          }
          const cleaned = sanitizeControlChars(body.title).trim();
          if (!cleaned || cleaned.length > MAX_TITLE_LEN) {
            throw createHttpError(
              400,
              `title must be between 1 and ${MAX_TITLE_LEN} characters`
            );
          }
          annotations.title = cleaned;
        }
        if (body.pinned !== undefined) {
          if (typeof body.pinned !== "boolean") {
            throw createHttpError(400, "pinned must be a boolean");
          }
          annotations.pinned = body.pinned;
        }
        if (body.starred !== undefined) {
          if (typeof body.starred !== "boolean") {
            throw createHttpError(400, "starred must be a boolean");
          }
          annotations.starred = body.starred;
        }
        if (body.archived !== undefined) {
          if (typeof body.archived !== "boolean") {
            throw createHttpError(400, "archived must be a boolean");
          }
          annotations.archived = body.archived;
        }

        if (Object.keys(annotations).length === 0) {
          throw createHttpError(400, "No valid annotation fields provided");
        }

        const updated = await rpcCall("UpdateConversation", {
          conversationId: convId,
          annotations,
        });
        if (annotations.archived === true) {
          removeAntigravityFromRpcCache(convId, true);
          await markDismissed("antigravity", convId, "archived");
          await pollFast();
        } else if (annotations.archived === false) {
          rpcCache.archivedIds.delete(convId);
          await unmarkDismissed("antigravity", convId);
          await pollFast();
        }
        triggerRefresh();
        return sendJson(res, 200, { ok: true, conversation: updated });
      } catch (err) {
        const code = err.statusCode || 502;
        return sendJson(res, code, { ok: false, error: err.message });
      }
    }

    if (req.method === "GET") {
      return await serveStatic(pathname, res);
    }

    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
  } catch (err) {
    console.error("[citadel] request error:", err.message);
    if (!res.headersSent) {
      sendJson(res, 500, { ok: false, error: "Internal server error" });
    } else if (!res.destroyed && !res.writableEnded) {
      res.end();
    }
  }
});

function shutdown() {
  if (fastPollTimer) clearInterval(fastPollTimer);
  if (rpcPollTimer) clearInterval(rpcPollTimer);
  if (updatePollTimer) clearInterval(updatePollTimer);
  if (updateStartupTimer) clearTimeout(updateStartupTimer);
  for (const client of Array.from(sseClients)) {
    client.cleanup();
  }
  server.close(() => process.exit(0));
  if (typeof server.closeIdleConnections === "function") {
    server.closeIdleConnections();
  }
  setTimeout(() => {
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
    process.exit(0);
  }, 2000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

function listenWithRetry(retriesLeft) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off("listening", onListening);
      if (err?.code === "EADDRINUSE" && retriesLeft > 0) {
        setTimeout(() => {
          listenWithRetry(retriesLeft - 1).then(resolve, reject);
        }, 200);
      } else {
        reject(err);
      }
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(PORT, HOST);
  });
}

// Boot sequence
async function start() {
  await loadDismissedState();
  // Build initial snapshot immediately so first page load never waits 5s on RPC
  await pollFast();
  await listenWithRetry(RESTART_RETRY ? 25 : 0);
  console.log(
    `[citadel] Citadel of Agents listening on http://${HOST}:${PORT}`
  );
  console.log(
    `[citadel] Gemini: ${BRAIN_DIR} (${LS_ADDRESS ? LS_ADDRESS : "disk-only"}) | Codex: ${CODEX_DIR} | Claude: ${CLAUDE_DIR}`
  );

  // Kick off background RPC sync immediately, then on intervals
  triggerRefresh();
  fastPollTimer = setInterval(pollFast, FAST_POLL_MS);
  rpcPollTimer = setInterval(triggerRefresh, RPC_POLL_MS);

  if (isAutoUpdateEnabled()) {
    updateStartupTimer = setTimeout(() => {
      updateStartupTimer = null;
      refreshUpdateStatus(false);
    }, 4000);
    updatePollTimer = setInterval(() => refreshUpdateStatus(false), UPDATE_CHECK_MS);
  }
}

start().catch((err) => {
  console.error("[citadel] Failed to start server:", err?.message || err);
  process.exit(1);
});
