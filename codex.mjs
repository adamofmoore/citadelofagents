// Local telemetry only. Never select titles, prompts, item_json, or rollouts.
import { homedir } from "node:os";
import path from "node:path";

let DatabaseSync = null;
try {
  ({ DatabaseSync } = await import("node:sqlite"));
} catch {
  DatabaseSync = null;
}

const HOME = process.env.CODEX_HOME || path.join(homedir(), ".codex");
const RECENT = 120_000;
const MAX_AGE = 12 * 60 * 60_000;
// Changing a thread's title or pin can touch its metadata long after an
// abandoned turn. Only timestamps from that turn can vouch for its age.
export function hasLiveTurn(turn, latestItemMs, now) {
  const last = Math.max(Number(turn.started_at || 0) * 1000, Number(latestItemMs || 0));
  return turn.status === "inProgress" && turn.completed_at == null &&
    last > 0 && now - last < MAX_AGE;
}
const activity = new Map([
  ["commandExecution", ["Command", "bunker"]],
  ["fileChange", ["File edit", "garage"]],
  ["imageView", ["Image inspection", "archives"]],
  ["agentMessage", ["Progress update", "war_room"]],
  ["webSearch", ["Research", "archives"]],
  ["subAgentActivity", ["Team coordination", "portal_nexus"]],
  ["mcpToolCall", ["Tool call", "bunker"]],
  ["collabAgentToolCall", ["Team coordination", "portal_nexus"]],
]);
const iso = ms => new Date(ms).toISOString();
const key = id => "codex:" + id;
const clean = text => String(text || "").replace(/[^a-zA-Z0-9 ._-]/g, "").slice(0, 52);

function collect(state, history, now) {
  // Spawn edges can outlive many turns. Only the newest turn determines activity.
  const threads = state.prepare(`
    SELECT t.id, t.agent_path, t.cwd, t.model, t.updated_at_ms, t.created_at_ms,
           e.parent_thread_id
      FROM threads t LEFT JOIN thread_spawn_edges e ON e.child_thread_id=t.id
     WHERE t.archived=0 AND t.updated_at_ms >= ?
     ORDER BY t.updated_at_ms DESC`).all(now - MAX_AGE);
  const latest = history.prepare(`
    SELECT turn_id, status, started_at, completed_at FROM thread_turns
    WHERE thread_id=? ORDER BY rollout_ordinal DESC LIMIT 1`);
  const items = history.prepare(`
    SELECT item_type, created_at_ms FROM thread_items
    WHERE thread_id=? AND turn_id=? ORDER BY rollout_ordinal DESC LIMIT 8`);
  const agents = [];
  for (const t of threads) {
    const turn = latest.get(t.id);
    if (!turn) continue;
    const turnItems = items.all(t.id, turn.turn_id);
    const isRunning = hasLiveTurn(turn, turnItems[0]?.created_at_ms, now);
    const finished = (turn.completed_at || 0) * 1000;
    if (!isRunning && (!finished || now - finished > RECENT)) continue;
    const isSubagent = Boolean(t.parent_thread_id || t.agent_path?.startsWith("/root/"));
    const label = isSubagent ? clean(t.agent_path?.split("/").at(-1)).replaceAll("_", " ") :
      clean(t.cwd?.split(/[\\/]/).at(-1));
    const title = "Codex · " + (label || (isSubagent ? "Worker" : "Session"));
    const events = turnItems
      .filter(e => activity.has(e.item_type) && e.created_at_ms)
      .slice(0, 4);
    const recentEvents = events.map(e => ({
      at: iso(e.created_at_ms), tool: "Codex", label: activity.get(e.item_type)[0], isError: false,
    }));
    const updateMs = finished || Math.max(t.updated_at_ms, turn.started_at * 1000, events[0]?.created_at_ms || 0);
    const last = recentEvents[0]?.label;
    const status = isRunning ? "Active" : turn.status === "completed" ? "Complete" :
      turn.status === "failed" ? "Failed" : "Stopped";
    const bubbleText = isRunning && last ? "Latest · " + last : status;
    agents.push({
      id: key(t.id), source: "codex", isSubagent, isRunning, title,
      parentId: t.parent_thread_id ? key(t.parent_thread_id) : null, subagentIds: [],
      modelDisplay: "Codex", model: clean(t.model), createTime: iso(t.created_at_ms),
      updateMs, updateTime: iso(updateMs), status,
      runState: isRunning ? "RUN_STATE_RUNNING" : "RUN_STATE_IDLE",
      room: isRunning ? (activity.get(events[0]?.item_type)?.[1] || "war_room") : "arcade",
      bubbleText, focus: bubbleText, recentEvents, steps: [], tags: ["Codex"],
    });
  }
  return agents;
}

// Reopen read-only handles on every tick so database replacement or a short
// lock never requires a restart. A missing source is distinct from zero agents.
export function readCodex(home = HOME, now = Date.now()) {
  if (!DatabaseSync) {
    return { connected: false, agents: [], sampledAt: now };
  }
  let state, history;
  try {
    const open = name => new DatabaseSync(path.join(home, name), { readOnly: true, timeout: 40 });
    state = open("state_5.sqlite");
    history = open("thread_history_1.sqlite");
    history.exec("BEGIN");
    return { connected: true, agents: collect(state, history, now), sampledAt: now };
  } catch {
    return { connected: false, agents: [], sampledAt: now };
  } finally {
    history?.close();
    state?.close();
  }
}
