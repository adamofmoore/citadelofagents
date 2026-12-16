/**
 * Multi-provider agent discovery & lifecycle actions for Citadel of Agents.
 *
 * Discovers live and idle sessions across:
 *   - Codex / ChatGPT (~/.codex/state_5.sqlite, sessions/, thread-writer-locks/)
 *   - Claude Code (~/.claude/projects/, sessions/)
 * Plus persistent dismissed/archived state so killed/dismissed idle agents stay gone
 * until they actively resume running.
 *
 * Zero external npm dependencies (uses Node 24 built-in fs/path/os/node:sqlite).
 */

import fsp from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { hasLiveTurn } from "./codex.mjs";

let DatabaseSync = null;
try {
  ({ DatabaseSync } = await import("node:sqlite"));
} catch {
  DatabaseSync = null;
}

export const CODEX_DIR =
  process.env.CITADEL_CODEX_DIR || path.join(os.homedir(), ".codex");
export const CLAUDE_DIR =
  process.env.CITADEL_CLAUDE_DIR || path.join(os.homedir(), ".claude");
export const STATE_FILE =
  process.env.CITADEL_STATE_FILE ||
  path.join(os.homedir(), ".citadel-agents-state.json");

const TAIL_BYTES = 128 * 1024;
const HEAD_BYTES = 24 * 1024;
const MAX_CACHE = 200;
const MAX_DISMISSED = 1000;

const codexTailCache = new Map();
const claudeHeadCache = new Map();
const claudeTailCache = new Map();
// Maps rawId -> { filePath, sessionDir, isSubagent, parentSessionId } for safe server-side Claude deletion
const claudePathIndex = new Map();

function createProviderError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// Persistent dismissed map: key = `${provider}:${rawId}` -> { dismissedAt, reason }
const dismissedMap = new Map();
let stateLoaded = false;
let stateSaveQueue = Promise.resolve();

function setBoundedCache(map, key, value, maxSize = MAX_CACHE) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
}

export function isPathInside(baseDir, targetPath) {
  if (!baseDir || !targetPath) return false;
  const normBase = path.resolve(baseDir);
  const normTarget = path.resolve(targetPath);
  const rel = path.relative(normBase, normTarget);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return false;
  if (process.platform === "win32") {
    const prefix = (normBase + path.sep).toLowerCase();
    return normTarget.toLowerCase().startsWith(prefix);
  }
  return normTarget.startsWith(normBase + path.sep);
}

export function stripMarkdown(raw) {
  return String(raw || "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|`+)/g, "")
    .replace(/(^|[\s(])[*_]+|[*_]+(?=[\s).,!?:;]|$)/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanTitle(raw, fallbackId) {
  const cleaned = stripMarkdown(raw);
  if (!cleaned) {
    return `Dimension ${String(fallbackId || "").slice(0, 6).toUpperCase()}`;
  }
  if (cleaned.length <= 64) return cleaned;
  return `${cleaned.slice(0, 61)}...`;
}

export function formatModelName(rawModel, provider = "antigravity") {
  if (!rawModel) {
    if (provider === "codex") return "Codex Agent";
    if (provider === "claude") return "Claude Code";
    return "Antigravity Agent";
  }
  const m = String(rawModel).toLowerCase();
  if (m.includes("neon-xhigh")) return "Gemini 4 Neon (XHigh)";
  if (m.includes("neon-high")) return "Gemini 4 Neon (High)";
  if (m.includes("neon")) return "Gemini 4 Neon";
  if (m.includes("hydrogen-tiered-xhigh")) return "Gemini 4 Pro (XHigh)";
  if (m.includes("hydrogen")) return "Gemini 4 Pro";
  if (m.includes("flash-lite") || m.includes("flash_lite")) return "Gemini Flash Lite";
  if (m.includes("flash")) return "Gemini Flash";
  if (m.includes("claude")) {
    const clean = String(rawModel)
      .replace(/^claude-/i, "Claude ")
      .replace(/-(\d+)-(\d+)(?:-\d{8})?$/, " $1.$2")
      .replace(/-/g, " ");
    return clean.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  }
  if (m.startsWith("gpt-")) {
    const clean = String(rawModel)
      .replace(/^gpt-/i, "GPT-")
      .replace(/-/g, " ")
      .replace(/\b([a-z])/g, (ch) => ch.toUpperCase());
    return clean.replace(/^GPT /, "GPT-");
  }
  if (/^o[1-9]\b/i.test(m)) {
    return `OpenAI ${rawModel}`;
  }
  return String(rawModel);
}

export function classifyRoomFromTool(toolName, status, runState) {
  if (runState === "RUN_STATE_CANCELLING" || status === "ERROR") {
    return "quarantine";
  }
  if (runState !== "RUN_STATE_RUNNING") {
    return "arcade";
  }
  if (!toolName) return "war_room";
  const t = String(toolName).toLowerCase();
  if (
    t.includes("edit_file") ||
    t.includes("write_file") ||
    t.includes("multi_replace") ||
    t.includes("apply_patch") ||
    t === "edit" ||
    t === "write" ||
    t === "multiedit" ||
    t === "notebookedit"
  ) {
    return "garage";
  }
  if (
    t.includes("run_command") ||
    t.includes("manage_task") ||
    t.includes("terminal") ||
    t === "exec" ||
    t === "exec_command" ||
    t === "write_stdin" ||
    t === "shell" ||
    t === "bash"
  ) {
    return "bunker";
  }
  if (
    t.includes("invoke_subagent") ||
    t.includes("define_subagent") ||
    t.includes("manage_subagents") ||
    t.includes("send_message") ||
    t.includes("run_workflow") ||
    t.includes("swarm") ||
    t.includes("spawn_agent") ||
    t.includes("close_agent") ||
    t.includes("resume_agent") ||
    t.includes("send_input") ||
    t === "agent" ||
    t === "task" ||
    t === "teamcreate" ||
    t === "teamdelete" ||
    t === "sendmessage"
  ) {
    return "portal_nexus";
  }
  if (
    t.includes("read_file") ||
    t.includes("search_web") ||
    t.includes("web_search") ||
    t.includes("search_marketplace") ||
    t.includes("grep") ||
    t.includes("find") ||
    t.includes("list_dir") ||
    t.includes("view_image") ||
    t === "read" ||
    t === "glob" ||
    t === "websearch" ||
    t === "webfetch"
  ) {
    return "archives";
  }
  if (
    t.includes("update_steps") ||
    t.includes("update_focus") ||
    t.includes("update_plan") ||
    t.includes("ask_question") ||
    t.includes("request_user_input") ||
    t.includes("planner") ||
    t === "todowrite" ||
    t === "taskcreate" ||
    t === "taskupdate" ||
    t === "wait"
  ) {
    return "war_room";
  }
  return "garage";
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

// --- Persistent dismissed state ---

export async function loadDismissedState() {
  if (stateLoaded) return;
  stateLoaded = true;
  try {
    const raw = await fsp.readFile(STATE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.dismissed === "object" && parsed.dismissed) {
      for (const [k, v] of Object.entries(parsed.dismissed)) {
        if (v && typeof v.dismissedAt === "number") {
          dismissedMap.set(k, {
            dismissedAt: v.dismissedAt,
            reason: v.reason === "deleted" ? "deleted" : "archived",
          });
        }
      }
    }
  } catch {
    // First run or unreadable state file
  }
}

function scheduleSaveState() {
  stateSaveQueue = stateSaveQueue
    .then(async () => {
      const obj = {
        version: 1,
        updatedAt: new Date().toISOString(),
        dismissed: Object.fromEntries(dismissedMap.entries()),
      };
      const payload = JSON.stringify(obj, null, 2);
      const tmp = `${STATE_FILE}.tmp.${process.pid}.${Date.now()}`;
      await fsp.writeFile(tmp, payload, "utf8");
      let renamed = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await fsp.rename(tmp, STATE_FILE);
          renamed = true;
          break;
        } catch (err) {
          if (
            attempt < 2 &&
            err &&
            (err.code === "EPERM" || err.code === "EACCES" || err.code === "EBUSY")
          ) {
            await new Promise((r) => setTimeout(r, 60 * (attempt + 1)));
            continue;
          }
          break;
        }
      }
      if (!renamed) {
        await fsp.writeFile(STATE_FILE, payload, "utf8");
        await fsp.unlink(tmp).catch(() => {});
      }
    })
    .catch((err) => {
      console.error("[citadel] failed to persist dismissed state:", err.message);
    });
  return stateSaveQueue;
}

export async function markDismissed(provider, rawId, reason = "archived") {
  await loadDismissedState();
  const key = `${provider}:${rawId}`;
  if (dismissedMap.has(key)) dismissedMap.delete(key);
  dismissedMap.set(key, {
    dismissedAt: Date.now(),
    reason: reason === "deleted" ? "deleted" : "archived",
  });
  while (dismissedMap.size > MAX_DISMISSED) {
    const oldest = dismissedMap.keys().next().value;
    dismissedMap.delete(oldest);
  }
  await scheduleSaveState();
}

export async function unmarkDismissed(provider, rawId) {
  await loadDismissedState();
  const key = `${provider}:${rawId}`;
  if (dismissedMap.delete(key)) {
    await scheduleSaveState();
  }
}

export function checkDismissed(provider, rawId, isRunning, updateMs) {
  const key = `${provider}:${rawId}`;
  const rec = dismissedMap.get(key);
  if (!rec) return false;
  // Auto-restore if the agent wakes back up after being dismissed
  if (isRunning && (updateMs || 0) > rec.dismissedAt + 3000) {
    dismissedMap.delete(key);
    scheduleSaveState();
    return false;
  }
  if (
    rec.reason === "archived" &&
    (updateMs || 0) > rec.dismissedAt + 10000
  ) {
    dismissedMap.delete(key);
    scheduleSaveState();
    return false;
  }
  return true;
}

// --- Codex / ChatGPT Provider ---

function parseCodexToolLabel(name, rawArgs) {
  const n = String(name || "").toLowerCase();
  let args = {};
  if (typeof rawArgs === "string") {
    try {
      args = JSON.parse(rawArgs);
    } catch {
      args = { raw: rawArgs };
    }
  } else if (rawArgs && typeof rawArgs === "object") {
    args = rawArgs;
  }

  if (n === "exec" || n === "exec_command" || n === "shell") {
    const cmd = String(args.cmd || args.command || args.raw || "")
      .replace(/\s+/g, " ")
      .trim();
    if (cmd.includes("load('board')")) {
      const m = cmd.match(/load\('board'\)\)\s*\(\s*["']([^"']{4,70})/);
      if (m) return `Board: ${m[1]}`;
      return "Updating team status board";
    }
    if (cmd) return `Terminal: ${cmd.slice(0, 48)}`;
    return "Running Codex command";
  }
  if (n === "spawn_agent") {
    const task = args.task_name || args.nickname || "worker";
    return `Summoning Codex worker: ${task}`;
  }
  if (n === "send_message" || n === "send_input") {
    const target = args.target || args.id || "subagent";
    return `Messaging Codex worker: ${String(target).slice(0, 30)}`;
  }
  if (n === "close_agent") {
    return "Closing Codex subagent";
  }
  if (n === "wait") {
    return "Waiting on background task";
  }
  if (n === "apply_patch") {
    const raw = String(args.raw || args.input || "");
    const m = raw.match(/\*\*\* (?:Update|Add|Delete) File:\s*([^\n\r]+)/);
    if (m) return `Patching ${path.basename(m[1].trim())}`;
    return "Applying code patch";
  }
  if (n === "update_plan") {
    return "Updating Codex mission plan";
  }
  if (n === "view_image") {
    const p = args.path ? path.basename(String(args.path)) : "image";
    return `Inspecting ${p}`;
  }
  if (n === "web_search" || n === "search_query") {
    return "Searching web";
  }
  return `Codex: ${String(name || "tool").replace(/_/g, " ")}`;
}

async function isFileActivelyLocked(filePath) {
  let fh = null;
  try {
    fh = await fsp.open(filePath, "r");
    const buf = Buffer.alloc(1);
    await fh.read(buf, 0, 1, 0);
    return false;
  } catch (err) {
    if (err && (err.code === "EBUSY" || err.code === "EPERM" || err.code === "EACCES")) {
      return true;
    }
    return false;
  } finally {
    if (fh) {
      await fh.close().catch(() => {});
    }
  }
}

async function getLockedCodexThreadIds() {
  const locked = new Set();
  const lockDir = path.join(CODEX_DIR, "thread-writer-locks");
  let entries;
  try {
    entries = await fsp.readdir(lockDir);
  } catch {
    return locked;
  }
  const lockFiles = entries.filter(
    (name) => name.endsWith(".lock") && !name.startsWith(".")
  );
  await Promise.all(
    lockFiles.map(async (name) => {
      const id = name.slice(0, -5);
      const fp = path.join(lockDir, name);
      if (await isFileActivelyLocked(fp)) {
        locked.add(id);
      }
    })
  );
  return locked;
}

async function parseCodexRolloutTail(id, filePath, stat) {
  const stamp = Math.max(stat.mtimeMs || 0, stat.ctimeMs || 0);
  const cacheKey = `${id}:${stat.size}:${Math.floor(stamp)}`;
  if (codexTailCache.has(cacheKey)) return codexTailCache.get(cacheKey);

  const readStart = Math.max(0, stat.size - TAIL_BYTES);
  const readLen = Math.min(stat.size, TAIL_BYTES);
  const raw = await readChunk(filePath, readStart, readLen);
  const lines = raw.split("\n");
  if (readStart > 0 && lines.length > 1) lines.shift();

  let lastTool = null;
  let lastToolLabel = null;
  let lastStatus = "DONE";
  let lastTimestampMs = 0;
  let lastStepIndex = 0;
  let focus = null;
  let steps = [];
  let turnEnded = false;
  const recentEvents = [];

  for (const line of lines) {
    if (!line || !line.startsWith("{")) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (obj.timestamp) {
      const ts = Date.parse(obj.timestamp);
      if (Number.isFinite(ts) && ts > lastTimestampMs) lastTimestampMs = ts;
    }
    if (typeof obj.ordinal === "number") {
      lastStepIndex = Math.max(lastStepIndex, obj.ordinal);
    }

    const p = obj.payload;
    if (obj.type === "event_msg" && p) {
      if (p.type === "task_complete") {
        turnEnded = true;
        lastStatus = "DONE";
      } else if (p.type === "turn_aborted") {
        turnEnded = true;
        lastStatus = "ERROR";
      } else if (p.type === "task_started") {
        turnEnded = false;
        lastStatus = "RUNNING";
      } else if (p.type === "error") {
        lastStatus = "ERROR";
        recentEvents.push({
          at: obj.timestamp || null,
          tool: "error",
          label: `Error: ${String(p.message || "Codex error").slice(0, 80)}`,
          step: obj.ordinal ?? null,
          isError: true,
        });
      }
    } else if (obj.type === "response_item" && p) {
      if (p.type === "function_call" || p.type === "custom_tool_call") {
        turnEnded = false;
        lastStatus = "RUNNING";
        const toolName = p.name || "tool";
        const rawArgs = p.arguments ?? p.input ?? "";
        const label = parseCodexToolLabel(toolName, rawArgs);
        lastTool = toolName;
        lastToolLabel = label;

        if (toolName === "update_plan" && typeof rawArgs === "string") {
          try {
            const parsed = JSON.parse(rawArgs);
            if (Array.isArray(parsed.plan)) {
              steps = parsed.plan
                .filter((s) => s && s.step)
                .map((s) => ({
                  title: String(s.step),
                  status:
                    s.status === "completed"
                      ? "done"
                      : s.status === "in_progress"
                        ? "in_progress"
                        : "pending",
                }));
              const active = steps.find((s) => s.status === "in_progress");
              if (active) focus = active.title;
            }
          } catch {
            // ignore
          }
        }

        recentEvents.push({
          at: obj.timestamp || null,
          tool: toolName,
          label,
          step: obj.ordinal ?? null,
        });
      }
    }
  }

  const parsed = {
    lastTool,
    lastToolLabel,
    lastStatus,
    lastTimestampMs,
    lastStepIndex,
    focus,
    steps,
    turnEnded,
    recentEvents: recentEvents.slice(-14).reverse(),
  };

  for (const k of codexTailCache.keys()) {
    if (k.startsWith(`${id}:`)) codexTailCache.delete(k);
  }
  setBoundedCache(codexTailCache, cacheKey, parsed);
  return parsed;
}

function parseCodexSourceMeta(sourceStr) {
  if (!sourceStr || typeof sourceStr !== "string") return null;
  if (!sourceStr.trim().startsWith("{")) return null;
  try {
    const obj = JSON.parse(sourceStr);
    const spawn = obj?.subagent?.thread_spawn;
    if (spawn && typeof spawn === "object") {
      return {
        parentThreadId: spawn.parent_thread_id || null,
        nickname: spawn.agent_nickname || null,
        agentPath: spawn.agent_path || null,
        agentRole: spawn.agent_role || null,
      };
    }
  } catch {
    // plain source string
  }
  return null;
}

const CODEX_ITEM_ACTIVITY = new Map([
  ["commandExecution", ["Terminal command", "bunker"]],
  ["fileChange", ["Editing files", "garage"]],
  ["imageView", ["Inspecting image", "archives"]],
  ["agentMessage", ["Status update", "war_room"]],
  ["webSearch", ["Searching web", "archives"]],
  ["subAgentActivity", ["Coordinating subagents", "portal_nexus"]],
  ["mcpToolCall", ["Running MCP tool", "bunker"]],
  ["collabAgentToolCall", ["Coordinating subagents", "portal_nexus"]],
]);

export async function scanCodexAgents(now) {
  const result = { detected: false, connected: false, agents: [], feed: [] };
  if (!DatabaseSync) return result;
  const dbPath = path.join(CODEX_DIR, "state_5.sqlite");
  try {
    await fsp.access(dbPath);
  } catch {
    return result;
  }
  result.detected = true;

  let rows = [];
  const spawnEdgeParents = new Map();
  const latestTurns = new Map();
  const recentTurnItems = new Map();
  let db = null;
  let historyDb = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: 1000 });
    rows = db
      .prepare(
        `SELECT id, rollout_path, created_at, updated_at, created_at_ms, updated_at_ms,
                source, model_provider, model, cwd, title, name,
                tokens_used, archived, is_pinned, agent_nickname, agent_role, agent_path,
                attached_thread_parent_id
         FROM threads
         WHERE archived = 0 AND (
           updated_at_ms >= ? OR id IN (
             SELECT id FROM threads WHERE archived = 0 ORDER BY updated_at_ms DESC LIMIT 40
           )
         )
         ORDER BY updated_at_ms DESC`
      )
      .all(now - 12 * 60 * 60_000);

    if (rows.length > 0) {
      try {
        const edges = db
          .prepare(
            `SELECT parent_thread_id, child_thread_id, status FROM thread_spawn_edges`
          )
          .all();
        for (const e of edges) {
          if (e.child_thread_id && e.parent_thread_id) {
            spawnEdgeParents.set(e.child_thread_id, e.parent_thread_id);
          }
        }
      } catch {
        // Optional table in older Codex schemas
      }
    }

    // Authoritative turn/activity status from thread_history_1.sqlite when present
    const historyPath = path.join(CODEX_DIR, "thread_history_1.sqlite");
    try {
      historyDb = new DatabaseSync(historyPath, { readOnly: true, timeout: 1000 });
      const latestTurnStmt = historyDb.prepare(
        `SELECT turn_id, status, started_at, completed_at
         FROM thread_turns
         WHERE thread_id = ?
         ORDER BY rollout_ordinal DESC
         LIMIT 1`
      );
      const itemsStmt = historyDb.prepare(
        `SELECT item_type, created_at_ms
         FROM thread_items
         WHERE thread_id = ? AND turn_id = ?
         ORDER BY rollout_ordinal DESC
         LIMIT 8`
      );
      for (const row of rows) {
        const turn = latestTurnStmt.get(row.id);
        if (turn) {
          latestTurns.set(row.id, turn);
          const items = itemsStmt.all(row.id, turn.turn_id);
          recentTurnItems.set(row.id, items);
        }
      }
      result.connected = true;
    } catch {
      // Optional; fallback to rollout + writer lock heuristics below
    }
  } catch (err) {
    console.error("[citadel] codex sqlite read error:", err.message);
    return result;
  } finally {
    try {
      historyDb?.close();
    } catch {
      // ignore
    }
    try {
      db?.close();
    } catch {
      // ignore
    }
  }

  const lockedIds = await getLockedCodexThreadIds();

  await Promise.all(
    rows.map(async (row) => {
      const rawId = String(row.id || "");
      if (!rawId) return;

      const sourceMeta = parseCodexSourceMeta(row.source);
      const rawParentId =
        sourceMeta?.parentThreadId ||
        row.attached_thread_parent_id ||
        spawnEdgeParents.get(rawId) ||
        null;
      const isSubagent = Boolean(rawParentId);

      const turn = latestTurns.get(rawId) || null;
      const turnItems = recentTurnItems.get(rawId) || [];

      let tail = null;
      let stat = null;
      if (
        !turn && row.rollout_path &&
        typeof row.rollout_path === "string" &&
        row.rollout_path.toLowerCase().endsWith(".jsonl") &&
        isPathInside(CODEX_DIR, row.rollout_path)
      ) {
        try {
          stat = await fsp.stat(row.rollout_path);
          tail = await parseCodexRolloutTail(rawId, row.rollout_path, stat);
        } catch {
          tail = null;
        }
      }

      const dbUpdatedMs =
        Number(row.updated_at_ms) || Number(row.updated_at) * 1000 || 0;
      const turnFinishedMs = turn?.completed_at ? Number(turn.completed_at) * 1000 : 0;
      const turnStartedMs = turn?.started_at ? Number(turn.started_at) * 1000 : 0;
      const newestItemMs = turnItems[0]?.created_at_ms || 0;
      const updateMs = Math.max(
        dbUpdatedMs,
        turnFinishedMs,
        turnStartedMs,
        newestItemMs,
        tail?.lastTimestampMs || 0,
        stat?.mtimeMs || 0,
        stat?.ctimeMs || 0
      );
      const ageMs = now - updateMs;
      const isLocked = lockedIds.has(rawId);
      const turnEnded = Boolean(tail?.turnEnded);

      // Authoritative run state from thread_turns if available; fallback to lock + rollout tail
      let runState = "RUN_STATE_IDLE";
      let statusLabel = "Idle";
      if (turn) {
        if (hasLiveTurn(turn, newestItemMs, now)) {
          runState = "RUN_STATE_RUNNING";
          statusLabel = "Active";
        } else if (turn.status === "completed") {
          statusLabel = "Complete";
        } else if (turn.status === "failed") {
          statusLabel = "Failed";
        } else {
          statusLabel = "Idle";
        }
      } else if (
        (!turnEnded && isLocked && ageMs < 15 * 60 * 1000) ||
        (!turnEnded && ageMs < 45 * 1000)
      ) {
        runState = "RUN_STATE_RUNNING";
        statusLabel = "Active";
      }
      const isRunning = runState === "RUN_STATE_RUNNING";

      if (checkDismissed("codex", rawId, isRunning, updateMs)) {
        return;
      }

      // Build readable title (especially for Codex subagents with nickname + path)
      const nickname = row.agent_nickname || sourceMeta?.nickname || null;
      const agentPath = row.agent_path || sourceMeta?.agentPath || null;
      const roleSlug = agentPath
        ? String(agentPath).split("/").filter(Boolean).pop()
        : row.agent_role || sourceMeta?.agentRole || null;

      let rawTitle = row.name || row.title || "";
      if (isSubagent && (nickname || roleSlug)) {
        if (nickname && roleSlug && nickname.toLowerCase() !== roleSlug.toLowerCase()) {
          rawTitle = `${nickname} (${roleSlug.replace(/_/g, " ")})`;
        } else {
          rawTitle = nickname || roleSlug;
        }
      }
      const title = cleanTitle(rawTitle, rawId);

      const topHistoryItem = turnItems.find((i) => CODEX_ITEM_ACTIVITY.has(i.item_type));
      const historyActivity = topHistoryItem
        ? CODEX_ITEM_ACTIVITY.get(topHistoryItem.item_type)
        : null;

      const room = isRunning
        ? historyActivity?.[1] ||
          classifyRoomFromTool(tail?.lastTool, tail?.lastStatus, runState)
        : "arcade";
      const bubbleText = isRunning ? historyActivity?.[0] || "Active" : statusLabel;
      // Keep unstructured command arguments, prompts and rollout text off the wire.
      const steps = [];
      const stepsTotal = steps.length;
      const stepsDone = steps.filter((s) => s.status === "done").length;

      const historyEvents = turnItems
        .filter((i) => CODEX_ITEM_ACTIVITY.has(i.item_type) && i.created_at_ms)
        .slice(0, 6)
        .map((i) => ({
          at: new Date(i.created_at_ms).toISOString(),
          tool: i.item_type,
          label: CODEX_ITEM_ACTIVITY.get(i.item_type)[0],
          step: null,
        }));
      const recentEvents = historyEvents;

      const agentId = `codex:${rawId}`;
      const parentId = rawParentId ? `codex:${rawParentId}` : null;

      const agent = {
        id: agentId,
        rawId,
        provider: "codex",
        source: "codex",
        providerLabel: "Codex",
        isSelf: false,
        isSubagent,
        parentId,
        title,
        summary: title,
        status: statusLabel,
        runState,
        isRunning,
        canArchive: !isRunning,
        canDelete: !isRunning,
        room,
        bubbleText: String(bubbleText || "").slice(0, 72),
        focus: bubbleText,
        lastTool: topHistoryItem?.item_type || null,
        lastToolLabel: historyActivity?.[0] || null,
        lastThinking: null,
        model: row.model || null,
        modelDisplay: formatModelName(row.model, "codex"),
        steps,
        stepsDone,
        stepsTotal,
        stepCount: tail?.lastStepIndex || 0,
        runningBgTasks: 0,
        tokens: {
          input: 0,
          output: 0,
          cache: 0,
          total: Number(row.tokens_used) || 0,
        },
        pinned: Boolean(row.is_pinned),
        starred: false,
        tags: ["codex", ...(row.git_branch ? [row.git_branch] : [])],
        createTime: row.created_at_ms
          ? new Date(Number(row.created_at_ms)).toISOString()
          : row.created_at
            ? new Date(Number(row.created_at) * 1000).toISOString()
            : null,
        updateTime: updateMs ? new Date(updateMs).toISOString() : null,
        updateMs,
        recentEvents,
        subagentIds: [],
      };

      result.agents.push(agent);

      for (const ev of recentEvents.slice(0, 4)) {
        result.feed.push({
          agentId,
          agentTitle: title,
          provider: "codex",
          providerLabel: "Codex",
          isSubagent,
          at: ev.at || agent.updateTime,
          tool: ev.tool,
          label: ev.label,
          isError: Boolean(ev.isError),
        });
      }
    })
  );

  return result;
}

async function withSqliteRetry(fn, retries = 3) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return fn();
    } catch (err) {
      const msg = String(err?.message || "");
      const isBusy =
        err?.errcode === 5 ||
        err?.errcode === 6 ||
        /database is locked|SQLITE_BUSY|SQLITE_LOCKED/i.test(msg);
      if (!isBusy || attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 120 * (attempt + 1)));
    }
  }
}

async function isRealPathInside(baseDir, targetPath) {
  if (!isPathInside(baseDir, targetPath)) return false;
  try {
    const [realBase, realTarget] = await Promise.all([
      fsp.realpath(baseDir),
      fsp.realpath(targetPath),
    ]);
    return isPathInside(realBase, realTarget);
  } catch {
    return false;
  }
}

export async function isCodexThreadRunning(rawId, now = Date.now()) {
  if (!rawId) return false;
  let turn = null;
  let newestItemMs = 0;
  let dbUpdatedMs = 0;
  let rolloutPath = null;

  if (DatabaseSync) {
    const dbPath = path.join(CODEX_DIR, "state_5.sqlite");
    const historyPath = path.join(CODEX_DIR, "thread_history_1.sqlite");
    let db = null;
    let historyDb = null;
    try {
      await fsp.access(dbPath);
      db = new DatabaseSync(dbPath, { readOnly: true, timeout: 1000 });
      const row = db
        .prepare(
          `SELECT rollout_path, updated_at, updated_at_ms FROM threads WHERE id = ?`
        )
        .get(rawId);
      if (row) {
        rolloutPath = row.rollout_path || null;
        dbUpdatedMs =
          Number(row.updated_at_ms) || Number(row.updated_at) * 1000 || 0;
      }
    } catch {
      // ignore
    } finally {
      try {
        db?.close();
      } catch {
        // ignore
      }
    }

    try {
      await fsp.access(historyPath);
      historyDb = new DatabaseSync(historyPath, { readOnly: true, timeout: 1000 });
      turn = historyDb
        .prepare(
          `SELECT turn_id, status, started_at, completed_at
           FROM thread_turns
           WHERE thread_id = ?
           ORDER BY rollout_ordinal DESC
           LIMIT 1`
        )
        .get(rawId);
      if (turn) {
        const newest = historyDb
          .prepare(
            `SELECT created_at_ms
             FROM thread_items
             WHERE thread_id = ? AND turn_id = ?
             ORDER BY rollout_ordinal DESC
             LIMIT 1`
          )
          .get(rawId, turn.turn_id);
        newestItemMs = newest?.created_at_ms || 0;
      }
    } catch {
      // Optional history DB
    } finally {
      try {
        historyDb?.close();
      } catch {
        // ignore
      }
    }
  }

  let stat = null;
  let tail = null;
  if (
    rolloutPath &&
    typeof rolloutPath === "string" &&
    rolloutPath.toLowerCase().endsWith(".jsonl") &&
    isPathInside(CODEX_DIR, rolloutPath)
  ) {
    try {
      stat = await fsp.stat(rolloutPath);
      tail = await parseCodexRolloutTail(rawId, rolloutPath, stat);
    } catch {
      tail = null;
    }
  }

  const lockDir = path.join(CODEX_DIR, "thread-writer-locks");
  const lockFile = path.join(lockDir, `${rawId}.lock`);
  const isLocked =
    isPathInside(lockDir, lockFile) && (await isFileActivelyLocked(lockFile));

  const turnFinishedMs = turn?.completed_at ? Number(turn.completed_at) * 1000 : 0;
  const turnStartedMs = turn?.started_at ? Number(turn.started_at) * 1000 : 0;
  const updateMs = Math.max(
    dbUpdatedMs,
    turnFinishedMs,
    turnStartedMs,
    newestItemMs,
    tail?.lastTimestampMs || 0,
    stat?.mtimeMs || 0,
    stat?.ctimeMs || 0
  );
  const ageMs = now - updateMs;
  const turnEnded = Boolean(tail?.turnEnded);

  if (turn) {
    if (
      turn.status === "inProgress" &&
      turn.completed_at == null &&
      ageMs < 12 * 60 * 60 * 1000
    ) {
      return true;
    }
    // Catch a brand-new turn written to rollout before thread_history_1.sqlite catches up
    const rolloutAgeMs = stat ? now - Math.max(stat.mtimeMs || 0, stat.ctimeMs || 0) : Infinity;
    if (isLocked && tail && !turnEnded && rolloutAgeMs < 15 * 1000) {
      return true;
    }
    return false;
  }

  return (
    (!turnEnded && isLocked && ageMs < 15 * 60 * 1000) ||
    (!turnEnded && ageMs < 45 * 1000)
  );
}

export async function archiveCodexThread(rawId) {
  if (!DatabaseSync) {
    throw createProviderError(
      503,
      "SQLite support unavailable for Codex thread archive"
    );
  }
  if (await isCodexThreadRunning(rawId)) {
    throw createProviderError(
      409,
      "Cannot archive an active Codex thread — wait until it is idle."
    );
  }
  const dbPath = path.join(CODEX_DIR, "state_5.sqlite");
  try {
    await fsp.access(dbPath);
  } catch {
    throw createProviderError(404, "Codex state database not found");
  }

  await withSqliteRetry(() => {
    const db = new DatabaseSync(dbPath, { timeout: 3000 });
    try {
      db.exec("PRAGMA busy_timeout = 3000;");
      const cols = db.prepare("PRAGMA table_info(threads)").all();
      const hasArchivedAt = cols.some((c) => c && c.name === "archived_at");
      if (hasArchivedAt) {
        const nowSec = Math.floor(Date.now() / 1000);
        db.prepare(
          "UPDATE threads SET archived = 1, archived_at = ? WHERE id = ?"
        ).run(nowSec, rawId);
      } else {
        db.prepare("UPDATE threads SET archived = 1 WHERE id = ?").run(rawId);
      }
    } finally {
      db.close();
    }
  });
  await markDismissed("codex", rawId, "archived");
  return { ok: true, action: "archived" };
}

export async function deleteCodexThread(rawId) {
  if (!DatabaseSync) {
    throw createProviderError(
      503,
      "SQLite support unavailable for Codex thread deletion"
    );
  }
  if (await isCodexThreadRunning(rawId)) {
    throw createProviderError(
      409,
      "Cannot delete an active Codex thread — wait until it is idle."
    );
  }
  const dbPath = path.join(CODEX_DIR, "state_5.sqlite");
  try {
    await fsp.access(dbPath);
  } catch {
    throw createProviderError(404, "Codex state database not found");
  }
  let rolloutPath = null;

  await withSqliteRetry(() => {
    const db = new DatabaseSync(dbPath, { timeout: 3000 });
    let inTx = false;
    try {
      db.exec("PRAGMA busy_timeout = 3000;");
      db.exec("BEGIN IMMEDIATE;");
      inTx = true;
      const row = db
        .prepare("SELECT rollout_path FROM threads WHERE id = ?")
        .get(rawId);
      rolloutPath = row?.rollout_path || null;
      const hasEdges = Boolean(
        db
          .prepare(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'thread_spawn_edges'"
          )
          .get()
      );
      if (hasEdges) {
        db.prepare(
          "DELETE FROM thread_spawn_edges WHERE child_thread_id = ? OR parent_thread_id = ?"
        ).run(rawId, rawId);
      }
      db.prepare("DELETE FROM threads WHERE id = ?").run(rawId);
      db.exec("COMMIT;");
      inTx = false;
    } catch (err) {
      if (inTx) {
        try {
          db.exec("ROLLBACK;");
        } catch {
          // ignore
        }
      }
      throw err;
    } finally {
      db.close();
    }
  });

  let fileNote = null;
  if (
    rolloutPath &&
    typeof rolloutPath === "string" &&
    rolloutPath.toLowerCase().endsWith(".jsonl") &&
    isPathInside(CODEX_DIR, rolloutPath)
  ) {
    try {
      const lst = await fsp.lstat(rolloutPath);
      if (
        lst.isFile() &&
        !lst.isSymbolicLink() &&
        (await isRealPathInside(CODEX_DIR, rolloutPath))
      ) {
        await fsp.unlink(rolloutPath);
      }
    } catch (err) {
      if (err && err.code !== "ENOENT") {
        fileNote =
          "Thread removed from Codex index (rollout file still held open by Codex)";
      }
    }
  }

  for (const k of codexTailCache.keys()) {
    if (k.startsWith(`${rawId}:`)) codexTailCache.delete(k);
  }
  await markDismissed("codex", rawId, "deleted");
  return { ok: true, action: "deleted", note: fileNote };
}

// --- Claude Code Provider ---

function isPidAlive(pid) {
  const num = Number(pid);
  if (!Number.isInteger(num) || num <= 0) return false;
  try {
    process.kill(num, 0);
    return true;
  } catch (err) {
    // EPERM means process exists but we don't own it
    return Boolean(err && err.code === "EPERM");
  }
}

async function getActiveClaudeSessionIds() {
  const active = new Set();
  const sessDir = path.join(CLAUDE_DIR, "sessions");
  let files;
  try {
    files = await fsp.readdir(sessDir);
  } catch {
    return active;
  }
  await Promise.all(
    files
      .filter((f) => f.endsWith(".json"))
      .map(async (f) => {
        try {
          const raw = await fsp.readFile(path.join(sessDir, f), "utf8");
          const data = JSON.parse(raw);
          const pid = data.pid ?? Number(f.replace(/\.json$/i, ""));
          if (data.sessionId && isPidAlive(pid)) {
            active.add(String(data.sessionId));
          }
        } catch {
          // ignore
        }
      })
  );
  return active;
}

function parseClaudeToolLabel(name, input) {
  const n = String(name || "");
  const args = input && typeof input === "object" ? input : {};
  if (n === "Bash") {
    const desc = args.description || String(args.command || "").split("\n")[0];
    return `Terminal: ${String(desc || "shell command").slice(0, 48)}`;
  }
  if (n === "Edit" || n === "Write" || n === "MultiEdit") {
    const p = args.file_path ? path.basename(String(args.file_path)) : "file";
    return `${n === "Write" ? "Writing" : "Editing"} ${p}`;
  }
  if (n === "Read") {
    const p = args.file_path ? path.basename(String(args.file_path)) : "file";
    return `Reading ${p}`;
  }
  if (n === "Grep" || n === "Glob") {
    return `Searching ${String(args.pattern || "codebase").slice(0, 36)}`;
  }
  if (n === "Agent" || n === "Task") {
    const desc = args.description || args.subagent_type || "subagent";
    return `Summoning Claude subagent: ${String(desc).slice(0, 36)}`;
  }
  if (n === "TodoWrite") {
    return "Updating Claude checklist";
  }
  if (n === "WebSearch" || n === "WebFetch") {
    return `Searching web: ${String(args.query || args.url || "").slice(0, 36)}`;
  }
  return `Claude: ${n || "tool"}`;
}

async function parseClaudeHead(rawId, filePath) {
  if (claudeHeadCache.has(rawId)) {
    const hit = claudeHeadCache.get(rawId);
    claudeHeadCache.delete(rawId);
    claudeHeadCache.set(rawId, hit);
    return hit;
  }
  let firstPrompt = null;
  let customTitle = null;
  let isSidechain = false;
  let parentSessionId = null;
  let agentId = null;
  try {
    const text = await readChunk(filePath, 0, HEAD_BYTES);
    const lines = text.split("\n");
    for (const line of lines) {
      if (!line || !line.startsWith("{")) continue;
      let obj;
      try {
        obj = JSON.parse(line);
      } catch {
        continue;
      }
      if (obj.isSidechain) isSidechain = true;
      if (obj.agentId && !agentId) agentId = String(obj.agentId);
      if (obj.type === "custom-title" && obj.customTitle) {
        customTitle = String(obj.customTitle);
      }
      if (obj.type === "summary" && obj.summary && !customTitle) {
        customTitle = String(obj.summary);
      }
      if (obj.type === "last-prompt" && obj.lastPrompt && !firstPrompt) {
        firstPrompt = stripMarkdown(obj.lastPrompt).slice(0, 160);
      }
      if (obj.type === "user" && !obj.isMeta && obj.message && !firstPrompt) {
        const c = obj.message.content;
        if (typeof c === "string" && c.trim() && !c.trim().startsWith("<")) {
          firstPrompt = stripMarkdown(c).slice(0, 160);
        } else if (Array.isArray(c)) {
          const tp = c.find(
            (part) =>
              part &&
              part.type === "text" &&
              typeof part.text === "string" &&
              !part.text.trim().startsWith("<")
          );
          if (tp) firstPrompt = stripMarkdown(tp.text).slice(0, 160);
        }
      }
      if (obj.sessionId && isSidechain && !parentSessionId) {
        parentSessionId = String(obj.sessionId);
      }
    }
  } catch {
    // ignore
  }
  const meta = { firstPrompt, customTitle, isSidechain, parentSessionId, agentId };
  setBoundedCache(claudeHeadCache, rawId, meta);
  return meta;
}

async function parseClaudeTail(rawId, filePath, stat) {
  const stamp = Math.max(stat.mtimeMs || 0, stat.ctimeMs || 0);
  const cacheKey = `${rawId}:${stat.size}:${Math.floor(stamp)}`;
  if (claudeTailCache.has(cacheKey)) return claudeTailCache.get(cacheKey);

  const readStart = Math.max(0, stat.size - TAIL_BYTES);
  const readLen = Math.min(stat.size, TAIL_BYTES);
  const raw = await readChunk(filePath, readStart, readLen);
  const lines = raw.split("\n");
  if (readStart > 0 && lines.length > 1) lines.shift();

  let model = null;
  let lastTool = null;
  let lastToolLabel = null;
  let lastStatus = "DONE";
  let lastTimestampMs = 0;
  let customTitle = null;
  let lastPrompt = null;
  let focus = null;
  let steps = [];
  let turnEnded = false;
  let inputTokens = 0;
  let outputTokens = 0;
  let cacheTokens = 0;
  let stepCount = 0;
  const recentEvents = [];

  for (const line of lines) {
    if (!line || !line.startsWith("{")) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    stepCount += 1;
    if (obj.timestamp) {
      const ts = Date.parse(obj.timestamp);
      if (Number.isFinite(ts) && ts > lastTimestampMs) lastTimestampMs = ts;
    }
    if (obj.type === "custom-title" && obj.customTitle) {
      customTitle = String(obj.customTitle);
    } else if (obj.type === "summary" && obj.summary) {
      customTitle = String(obj.summary);
    } else if (obj.type === "last-prompt" && obj.lastPrompt) {
      lastPrompt = stripMarkdown(obj.lastPrompt).slice(0, 160);
    } else if (
      obj.type === "system" &&
      (obj.subtype === "turn_duration" || obj.subtype === "stop_hook_summary")
    ) {
      turnEnded = true;
      lastStatus = "DONE";
    } else if (obj.type === "cost-state") {
      turnEnded = true;
    } else if (obj.type === "user" && !obj.isMeta) {
      turnEnded = false;
      lastStatus = "RUNNING";
    } else if (obj.type === "assistant" && obj.message) {
      if (obj.message.model) model = obj.message.model;
      const usage = obj.message.usage;
      if (usage) {
        inputTokens += Number(usage.input_tokens) || 0;
        outputTokens += Number(usage.output_tokens) || 0;
        cacheTokens += Number(usage.cache_read_input_tokens) || 0;
      }
      if (obj.message.stop_reason === "end_turn") {
        turnEnded = true;
        lastStatus = "DONE";
      }
      if (Array.isArray(obj.message.content)) {
        for (const item of obj.message.content) {
          if (!item) continue;
          if (item.type === "tool_use" && item.name) {
            turnEnded = false;
            lastStatus = "RUNNING";
            lastTool = item.name;
            lastToolLabel = parseClaudeToolLabel(item.name, item.input);
            if (item.name === "TodoWrite" && Array.isArray(item.input?.todos)) {
              steps = item.input.todos
                .filter((t) => t && t.content)
                .map((t) => ({
                  title: String(t.content),
                  status:
                    t.status === "completed"
                      ? "done"
                      : t.status === "in_progress"
                        ? "in_progress"
                        : "pending",
                }));
              const active = steps.find((s) => s.status === "in_progress");
              if (active) focus = active.title;
            }
            recentEvents.push({
              at: obj.timestamp || null,
              tool: item.name,
              label: lastToolLabel,
              step: stepCount,
            });
          } else if (item.type === "text" && item.text && !focus) {
            focus = stripMarkdown(item.text).slice(0, 120);
          }
        }
      }
    }
  }

  const parsed = {
    model,
    lastTool,
    lastToolLabel,
    lastStatus,
    lastTimestampMs,
    customTitle,
    lastPrompt,
    focus,
    steps,
    turnEnded,
    stepCount,
    tokens: {
      input: inputTokens,
      output: outputTokens,
      cache: cacheTokens,
      total: inputTokens + outputTokens,
    },
    recentEvents: recentEvents.slice(-14).reverse(),
  };

  for (const k of claudeTailCache.keys()) {
    if (k.startsWith(`${rawId}:`)) claudeTailCache.delete(k);
  }
  setBoundedCache(claudeTailCache, cacheKey, parsed);
  return parsed;
}

async function scanRecentClaudeFiles(limit = 24) {
  const projectsDir = path.join(CLAUDE_DIR, "projects");
  let projDirs;
  try {
    projDirs = await fsp.readdir(projectsDir, { withFileTypes: true });
  } catch {
    return { detected: false, files: [] };
  }

  const found = [];
  await Promise.all(
    projDirs
      .filter((d) => d.isDirectory() && !d.name.startsWith("."))
      .map(async (proj) => {
        const projPath = path.join(projectsDir, proj.name);
        let ents;
        try {
          ents = await fsp.readdir(projPath, { withFileTypes: true });
        } catch {
          return;
        }
        await Promise.all(
          ents.map(async (e) => {
            if (e.isFile() && e.name.endsWith(".jsonl")) {
              const fp = path.join(projPath, e.name);
              try {
                const st = await fsp.stat(fp);
                if (st.size < 20) return;
                const base = e.name.slice(0, -6);
                const isSubFile = base.startsWith("agent-");
                found.push({
                  rawId: base,
                  filePath: fp,
                  sessionDir: isSubFile ? null : path.join(projPath, base),
                  parentSessionId: null,
                  isSubagent: isSubFile,
                  projectName: proj.name,
                  stat: st,
                });
              } catch {
                // ignore
              }
            } else if (e.isDirectory() && /^[0-9a-f-]{36}$/i.test(e.name)) {
              // Check <sessionUuid>/subagents/*.jsonl
              const subDir = path.join(projPath, e.name, "subagents");
              let subEnts;
              try {
                subEnts = await fsp.readdir(subDir, { withFileTypes: true });
              } catch {
                return;
              }
              await Promise.all(
                subEnts
                  .filter((se) => se.isFile() && se.name.endsWith(".jsonl"))
                  .map(async (se) => {
                    const sfp = path.join(subDir, se.name);
                    try {
                      const st = await fsp.stat(sfp);
                      if (st.size < 20) return;
                      const subBase = se.name.slice(0, -6);
                      found.push({
                        rawId: `${e.name}_${subBase}`,
                        filePath: sfp,
                        sessionDir: null,
                        parentSessionId: e.name,
                        isSubagent: true,
                        projectName: proj.name,
                        stat: st,
                      });
                    } catch {
                      // ignore
                    }
                  })
              );
            }
          })
        );
      })
  );

  found.sort(
    (a, b) =>
      Math.max(b.stat.mtimeMs, b.stat.ctimeMs) -
      Math.max(a.stat.mtimeMs, a.stat.ctimeMs)
  );
  return { detected: true, files: found.slice(0, limit) };
}

export async function scanClaudeAgents(now) {
  const result = { detected: false, agents: [], feed: [] };
  const [{ detected, files }, activeSessionIds] = await Promise.all([
    scanRecentClaudeFiles(24),
    getActiveClaudeSessionIds(),
  ]);
  result.detected = detected;
  if (!detected || files.length === 0) return result;

  await Promise.all(
    files.map(async (f) => {
      setBoundedCache(
        claudePathIndex,
        f.rawId,
        {
          filePath: f.filePath,
          sessionDir: f.sessionDir,
          isSubagent: f.isSubagent,
          parentSessionId: f.parentSessionId,
        },
        MAX_CACHE
      );

      const [head, tail] = await Promise.all([
        parseClaudeHead(f.rawId, f.filePath),
        parseClaudeTail(f.rawId, f.filePath, f.stat),
      ]);

      const updateMs = Math.max(
        tail.lastTimestampMs || 0,
        f.stat.mtimeMs || 0,
        f.stat.ctimeMs || 0
      );
      const ageMs = now - updateMs;
      const isPidActive =
        activeSessionIds.has(f.rawId) ||
        Boolean(f.parentSessionId && activeSessionIds.has(f.parentSessionId));
      const turnEnded = Boolean(tail.turnEnded);

      let runState = "RUN_STATE_IDLE";
      if (
        (isPidActive && !turnEnded && ageMs < 15 * 60 * 1000) ||
        (!turnEnded && ageMs < 35 * 1000)
      ) {
        runState = "RUN_STATE_RUNNING";
      }
      const isRunning = runState === "RUN_STATE_RUNNING";

      if (checkDismissed("claude", f.rawId, isRunning, updateMs)) {
        return;
      }

      const rawParentId =
        f.parentSessionId || (head.isSidechain ? head.parentSessionId : null);
      const isSubagent = Boolean(f.isSubagent || head.isSidechain);
      const rawTitle =
        tail.customTitle ||
        head.customTitle ||
        tail.lastPrompt ||
        head.firstPrompt ||
        f.projectName.replace(/^[A-Z]--/i, "").replace(/-/g, " ");
      const title = cleanTitle(rawTitle, f.rawId);

      const room = classifyRoomFromTool(tail.lastTool, tail.lastStatus, runState);
      const bubbleText = isRunning
        ? tail.focus || tail.lastToolLabel || "Running Claude Code..."
        : "Chilling at Blips & Chitz";

      const steps = tail.steps || [];
      const stepsTotal = steps.length;
      const stepsDone = steps.filter((s) => s.status === "done").length;

      const agentId = `claude:${f.rawId}`;
      const parentId = rawParentId ? `claude:${rawParentId}` : null;

      const agent = {
        id: agentId,
        rawId: f.rawId,
        provider: "claude",
        providerLabel: "Claude",
        isSelf: false,
        isSubagent,
        parentId,
        title,
        summary: head.firstPrompt || tail.lastPrompt || "",
        runState,
        isRunning,
        canArchive: !isRunning,
        canDelete: !isRunning,
        room,
        bubbleText: String(bubbleText || "").slice(0, 72),
        focus: tail.focus || null,
        lastTool: tail.lastTool || null,
        lastToolLabel: tail.lastToolLabel || null,
        lastThinking: null,
        model: tail.model || null,
        modelDisplay: formatModelName(tail.model, "claude"),
        steps,
        stepsDone,
        stepsTotal,
        stepCount: tail.stepCount || 0,
        runningBgTasks: 0,
        tokens: tail.tokens,
        pinned: false,
        starred: false,
        tags: ["claude-code"],
        createTime: f.stat.birthtimeMs
          ? new Date(f.stat.birthtimeMs).toISOString()
          : null,
        updateTime: updateMs ? new Date(updateMs).toISOString() : null,
        updateMs,
        recentEvents: tail.recentEvents || [],
        subagentIds: [],
      };

      result.agents.push(agent);

      for (const ev of (tail.recentEvents || []).slice(0, 4)) {
        result.feed.push({
          agentId,
          agentTitle: title,
          provider: "claude",
          providerLabel: "Claude",
          isSubagent,
          at: ev.at || agent.updateTime,
          tool: ev.tool,
          label: ev.label,
          isError: Boolean(ev.isError),
        });
      }
    })
  );

  return result;
}

async function isClaudeTranscriptRunning(rawId, filePath, isPidActive, now) {
  let st;
  try {
    st = await fsp.stat(filePath);
  } catch {
    return false;
  }
  const tail = await parseClaudeTail(rawId, filePath, st);
  const updateMs = Math.max(
    tail.lastTimestampMs || 0,
    st.mtimeMs || 0,
    st.ctimeMs || 0
  );
  const ageMs = now - updateMs;
  const turnEnded = Boolean(tail.turnEnded);
  return (
    (isPidActive && !turnEnded && ageMs < 15 * 60 * 1000) ||
    (!turnEnded && ageMs < 35 * 1000)
  );
}

export async function isClaudeSessionRunning(rawId, now = Date.now()) {
  const entry = claudePathIndex.get(rawId);
  const activeSessionIds = await getActiveClaudeSessionIds();
  const isPidActive =
    activeSessionIds.has(rawId) ||
    Boolean(entry?.parentSessionId && activeSessionIds.has(entry.parentSessionId));

  if (!entry || !entry.filePath) {
    return false;
  }
  if (await isClaudeTranscriptRunning(rawId, entry.filePath, isPidActive, now)) {
    return true;
  }
  // If this is a parent session, also ensure none of its nested subagents are running
  if (!entry.isSubagent && entry.sessionDir) {
    const subDir = path.join(entry.sessionDir, "subagents");
    let subEnts;
    try {
      subEnts = await fsp.readdir(subDir, { withFileTypes: true });
    } catch {
      subEnts = [];
    }
    for (const se of subEnts) {
      if (!se.isFile() || !se.name.endsWith(".jsonl")) continue;
      const subId = `${rawId}_${se.name.slice(0, -6)}`;
      const sfp = path.join(subDir, se.name);
      if (await isClaudeTranscriptRunning(subId, sfp, isPidActive, now)) {
        return true;
      }
    }
  }
  return false;
}

export async function archiveClaudeSession(rawId) {
  if (await isClaudeSessionRunning(rawId)) {
    throw createProviderError(
      409,
      "Cannot dismiss an active Claude session — wait until it is idle."
    );
  }
  await markDismissed("claude", rawId, "archived");
  return { ok: true, action: "dismissed" };
}

export async function deleteClaudeSession(rawId) {
  if (await isClaudeSessionRunning(rawId)) {
    throw createProviderError(
      409,
      "Cannot delete an active Claude session — wait until it is idle."
    );
  }
  const projectsDir = path.join(CLAUDE_DIR, "projects");
  const entry = claudePathIndex.get(rawId);
  if (!entry || !entry.filePath) {
    throw createProviderError(
      404,
      "Claude session file not found in current index"
    );
  }
  if (
    !isPathInside(projectsDir, entry.filePath) ||
    !entry.filePath.toLowerCase().endsWith(".jsonl")
  ) {
    throw createProviderError(
      403,
      "Refusing to delete path outside Claude projects directory"
    );
  }

  try {
    const lst = await fsp.lstat(entry.filePath);
    if (lst.isSymbolicLink() || !lst.isFile()) {
      throw createProviderError(403, "Refusing to delete non-regular Claude session file");
    }
    if (!(await isRealPathInside(projectsDir, entry.filePath))) {
      throw createProviderError(
        403,
        "Refusing to delete path resolving outside Claude projects directory"
      );
    }
    await fsp.unlink(entry.filePath);
  } catch (err) {
    if (!err || err.code !== "ENOENT") throw err;
  }

  if (
    !entry.isSubagent &&
    entry.sessionDir &&
    isPathInside(projectsDir, entry.sessionDir) &&
    path.dirname(path.resolve(entry.sessionDir)) ===
      path.dirname(path.resolve(entry.filePath)) &&
    path.basename(entry.sessionDir) === rawId
  ) {
    try {
      const dstat = await fsp.lstat(entry.sessionDir);
      if (
        dstat.isDirectory() &&
        !dstat.isSymbolicLink() &&
        (await isRealPathInside(projectsDir, entry.sessionDir))
      ) {
        await fsp.rm(entry.sessionDir, { recursive: true, force: true });
      }
    } catch {
      // ignore ENOENT or already-removed directory
    }
  }

  claudePathIndex.delete(rawId);
  claudeHeadCache.delete(rawId);
  for (const k of claudeTailCache.keys()) {
    if (k.startsWith(`${rawId}:`)) claudeTailCache.delete(k);
  }
  await markDismissed("claude", rawId, "deleted");
  return { ok: true, action: "deleted" };
}
