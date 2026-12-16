import assert from "node:assert/strict";
import { mkdtempDisposableSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { readCodex } from "./codex.mjs";

const NOW = Date.UTC(2026, 11, 15);
const ROOT = "01a20000-0000-7000-8000-000000000001";
const CHILD = "01a20000-0000-7000-8000-000000000002";
const PRIVATE = "DO_NOT_PUBLISH_THIS_PROMPT";

function fixture(t, beforeOpen) {
  const dir = mkdtempDisposableSync(join(tmpdir(), "citadel-codex-"));
  const home = dir.path;
  let state, history;
  t.after(() => {
    state?.close();
    history?.close();
    dir.remove();
  });
  beforeOpen?.(home);
  state = new DatabaseSync(join(home, "state_5.sqlite"));
  history = new DatabaseSync(join(home, "thread_history_1.sqlite"));
  state.exec(`
    CREATE TABLE threads (
      id TEXT PRIMARY KEY, agent_path TEXT, cwd TEXT, model TEXT, updated_at_ms INTEGER,
      created_at_ms INTEGER, archived INTEGER, title TEXT, first_user_message TEXT
    );
    CREATE TABLE thread_spawn_edges (
      parent_thread_id TEXT, child_thread_id TEXT PRIMARY KEY, status TEXT
    );
  `);
  history.exec(`
    CREATE TABLE thread_turns (
      thread_id TEXT, turn_id TEXT, rollout_ordinal INTEGER, status TEXT,
      started_at INTEGER, completed_at INTEGER, PRIMARY KEY(thread_id, turn_id)
    );
    CREATE TABLE thread_items (
      thread_id TEXT, turn_id TEXT, rollout_ordinal INTEGER, created_at_ms INTEGER,
      item_type TEXT, item_json TEXT, PRIMARY KEY(thread_id, rollout_ordinal)
    );
  `);
  function thread(id, { updated = NOW, archived = 0 } = {}) {
    const path = id === ROOT ? null : "/root/wing_review";
    state.prepare("INSERT INTO threads VALUES (?,?,?,?,?,?,?,?,?)").run(
      id, path, "D:/work/example", "gpt-6", updated, updated - 60_000, archived, PRIVATE, PRIVATE
    );
    if (path) {
      state.prepare("INSERT INTO thread_spawn_edges VALUES (?,?,'open')").run(ROOT, id);
    }
  }
  function turn(id, status, ordinal = 1, at = NOW, itemType = "commandExecution") {
    // The history DB uses seconds for turns but milliseconds for individual items.
    const seconds = Math.floor(at / 1000);
    const turnId = "turn-" + ordinal;
    history.prepare("INSERT INTO thread_turns VALUES (?,?,?,?,?,?)").run(
      id, turnId, ordinal, status, seconds - 5, status === "inProgress" ? null : seconds
    );
    history.prepare("INSERT INTO thread_items VALUES (?,?,?,?,?,?)").run(
      id, turnId, ordinal + 1, at, itemType, JSON.stringify({ command: PRIVATE })
    );
  }
  return { thread, turn, read: (now = NOW) => readCodex(home, now) };
}

test("links running workers to their Codex parent without publishing prompts or commands", (t) => {
  const { thread, turn, read } = fixture(t);
  thread(ROOT);
  thread(CHILD);
  turn(ROOT, "inProgress");
  turn(CHILD, "inProgress");
  const snapshot = read();
  assert.equal(snapshot.connected, true);
  assert.equal(snapshot.agents.length, 2);
  const parent = snapshot.agents.find((agent) => agent.id === "codex:" + ROOT);
  const worker = snapshot.agents.find((agent) => agent.id === "codex:" + CHILD);
  assert.equal(parent.parentId, null);
  assert.equal(parent.isSubagent, false);
  assert.equal(worker.parentId, parent.id);
  assert.equal(worker.isSubagent, true);
  for (const agent of [parent, worker]) {
    assert.equal(agent.source, "codex");
    assert.equal(agent.isRunning, true);
    assert.match(agent.title, /\S/);
    assert.equal(agent.updateMs, NOW);
    assert.deepEqual(agent.recentEvents.map((event) => event.label), ["Command"]);
  }
  assert.doesNotMatch(JSON.stringify(snapshot), new RegExp(PRIVATE));
});

test("a resumed turn cannot reuse an earlier turn's activity or expose unknown item types", (t) => {
  const { thread, turn, read } = fixture(t);
  thread(ROOT);
  turn(ROOT, "interrupted", 1, NOW - 15_000);
  assert.equal(read().agents[0].isRunning, false);
  turn(ROOT, "inProgress", 10, NOW, PRIVATE);
  const [resumed] = read().agents;
  assert.equal(resumed.isRunning, true);
  assert.deepEqual(resumed.recentEvents, []);
  assert.doesNotMatch(JSON.stringify(resumed), new RegExp(PRIVATE));
});

test("the newest turn wins over an open spawn edge and completed workers expire", (t) => {
  const { thread, turn, read } = fixture(t);
  thread(ROOT);
  thread(CHILD);
  turn(ROOT, "inProgress");
  turn(CHILD, "inProgress", 1, NOW - 30_000);
  const worker = (now) => read(now).agents.find((agent) => agent.id === "codex:" + CHILD);
  assert.equal(worker(NOW).isRunning, true);
  turn(CHILD, "completed", 10);
  assert.equal(worker(NOW + 1_000).isRunning, false);
  assert.equal(worker(NOW + 121_000), undefined);
});

test("archived threads and abandoned turns older than twelve hours never count as active", (t) => {
  const { thread, turn, read } = fixture(t);
  const stale = NOW - 12 * 60 * 60 * 1000 - 1_000;
  thread(ROOT, { updated: stale });
  turn(ROOT, "inProgress", 1, stale);
  thread(CHILD, { archived: 1 });
  turn(CHILD, "inProgress");
  const snapshot = read();
  assert.equal(snapshot.connected, true);
  assert.deepEqual(snapshot.agents, []);
});

test("missing databases remain absent and the next poll recovers after they appear", (t) => {
  const { thread, turn, read } = fixture(t, (home) => {
    const missing = readCodex(home, NOW);
    assert.equal(missing.connected, false);
    assert.deepEqual(missing.agents, []);
    assert.deepEqual(readdirSync(home), []);
  });
  thread(ROOT);
  turn(ROOT, "inProgress");
  const recovered = read();
  assert.equal(recovered.connected, true);
  assert.equal(recovered.agents[0].isRunning, true);
});

test("a recent metadata edit cannot revive an abandoned in-progress turn", (t) => {
  const { thread, turn, read } = fixture(t);
  thread(ROOT);
  turn(ROOT, "inProgress", 1, NOW - 13 * 60 * 60_000);
  assert.deepEqual(read().agents, []);
});
