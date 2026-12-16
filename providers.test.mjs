import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

// Isolate provider directories to a temp sandbox before importing providers.mjs
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "citadel-providers-test-"));
const CODEX_DIR = path.join(SANDBOX, "codex");
const CLAUDE_DIR = path.join(SANDBOX, "claude");
const STATE_FILE = path.join(SANDBOX, "state.json");

fs.mkdirSync(path.join(CODEX_DIR, "sessions"), { recursive: true });
fs.mkdirSync(path.join(CLAUDE_DIR, "projects", "D--GitHub-demo"), { recursive: true });
fs.mkdirSync(path.join(CLAUDE_DIR, "sessions"), { recursive: true });

process.env.CITADEL_CODEX_DIR = CODEX_DIR;
process.env.CITADEL_CLAUDE_DIR = CLAUDE_DIR;
process.env.CITADEL_STATE_FILE = STATE_FILE;

const providers = await import("./providers.mjs");

test.after(async () => {
  await fsp.rm(SANDBOX, { recursive: true, force: true }).catch(() => {});
});

function setupCodexDbs(now) {
  const statePath = path.join(CODEX_DIR, "state_5.sqlite");
  const histPath = path.join(CODEX_DIR, "thread_history_1.sqlite");
  const rolloutActive = path.join(CODEX_DIR, "sessions", "rollout-active.jsonl");
  const rolloutIdle = path.join(CODEX_DIR, "sessions", "rollout-idle.jsonl");

  fs.writeFileSync(
    rolloutActive,
    JSON.stringify({
      timestamp: new Date(now - 2000).toISOString(),
      ordinal: 12,
      type: "response_item",
      payload: { type: "custom_tool_call", name: "exec", input: "npm test" },
    }) + "\n"
  );
  fs.writeFileSync(
    rolloutIdle,
    JSON.stringify({
      timestamp: new Date(now - 600_000).toISOString(),
      ordinal: 5,
      type: "event_msg",
      payload: { type: "task_complete" },
    }) + "\n"
  );

  const sdb = new DatabaseSync(statePath);
  sdb.exec(`
    CREATE TABLE threads (
      id TEXT PRIMARY KEY, rollout_path TEXT, created_at INTEGER, updated_at INTEGER,
      created_at_ms INTEGER, updated_at_ms INTEGER, source TEXT, model_provider TEXT,
      model TEXT, cwd TEXT, title TEXT, name TEXT, preview TEXT, first_user_message TEXT,
      tokens_used INTEGER, archived INTEGER, archived_at INTEGER, is_pinned INTEGER,
      agent_nickname TEXT, agent_role TEXT, agent_path TEXT, git_branch TEXT,
      attached_thread_parent_id TEXT
    );
    CREATE TABLE thread_spawn_edges (
      parent_thread_id TEXT, child_thread_id TEXT PRIMARY KEY, status TEXT
    );
  `);

  const activeId = "01a20000-0000-7000-8000-000000000101";
  const idleSubId = "01a20000-0000-7000-8000-000000000102";
  const sec = Math.floor(now / 1000);

  sdb
    .prepare(
      `INSERT INTO threads VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      activeId,
      rolloutActive,
      sec - 300,
      sec - 2,
      now - 300_000,
      now - 2000,
      "vscode",
      "openai",
      "gpt-6.3-astra",
      "D:/GitHub/demo",
      "Main Codex Mission",
      null,
      null,
      "Main Codex Mission",
      12345,
      0,
      null,
      0,
      null,
      null,
      null,
      "main",
      null
    );
  sdb
    .prepare(
      `INSERT INTO threads VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      idleSubId,
      rolloutIdle,
      sec - 900,
      sec - 600,
      now - 900_000,
      now - 600_000,
      JSON.stringify({
        subagent: {
          thread_spawn: {
            parent_thread_id: activeId,
            agent_nickname: "Aristotle",
            agent_path: "/root/physics_review",
          },
        },
      }),
      "openai",
      "gpt-6.3-astra",
      "D:/GitHub/demo",
      "",
      null,
      null,
      "",
      4096,
      0,
      null,
      0,
      "Aristotle",
      null,
      "/root/physics_review",
      "main",
      null
    );
  sdb
    .prepare(`INSERT INTO thread_spawn_edges VALUES (?, ?, 'open')`)
    .run(activeId, idleSubId);
  sdb.close();

  const hdb = new DatabaseSync(histPath);
  hdb.exec(`
    CREATE TABLE thread_turns (
      thread_id TEXT, turn_id TEXT, rollout_ordinal INTEGER, status TEXT,
      started_at INTEGER, completed_at INTEGER, PRIMARY KEY(thread_id, turn_id)
    );
    CREATE TABLE thread_items (
      thread_id TEXT, turn_id TEXT, rollout_ordinal INTEGER, created_at_ms INTEGER,
      item_type TEXT, item_json TEXT, PRIMARY KEY(thread_id, rollout_ordinal)
    );
  `);
  hdb
    .prepare(`INSERT INTO thread_turns VALUES (?,?,?,?,?,?)`)
    .run(activeId, "t1", 1, "inProgress", sec - 10, null);
  hdb
    .prepare(`INSERT INTO thread_items VALUES (?,?,?,?,?,?)`)
    .run(activeId, "t1", 2, now - 2000, "commandExecution", "{}");
  hdb
    .prepare(`INSERT INTO thread_turns VALUES (?,?,?,?,?,?)`)
    .run(idleSubId, "t1", 1, "completed", sec - 620, sec - 600);
  hdb.close();

  return { activeId, idleSubId, rolloutIdle };
}

test("Codex discovery links active parent & idle subagent, then archives and deletes idle thread", async () => {
  const now = Date.now();
  const { activeId, idleSubId, rolloutIdle } = setupCodexDbs(now);

  await providers.loadDismissedState();
  const scan1 = await providers.scanCodexAgents(now);
  assert.equal(scan1.detected, true);
  assert.equal(scan1.agents.length, 2);

  const parent = scan1.agents.find((a) => a.rawId === activeId);
  const sub = scan1.agents.find((a) => a.rawId === idleSubId);
  assert.equal(parent.isRunning, true);
  assert.equal(parent.canArchive, false);
  assert.equal(parent.canDelete, false);
  assert.equal(sub.isRunning, false);
  assert.equal(sub.isSubagent, true);
  assert.equal(sub.parentId, `codex:${activeId}`);
  assert.equal(sub.canArchive, true);
  assert.equal(sub.canDelete, true);
  assert.match(sub.title, /Aristotle/);
  assert.equal(scan1.connected, true);
  assert.doesNotMatch(JSON.stringify(scan1), /npm test/);

  // A busy dashboard can have over forty more recently completed chats.
  // The older live parent must remain visible and counted exactly once.
  const state = new DatabaseSync(path.join(CODEX_DIR, "state_5.sqlite"));
  const history = new DatabaseSync(path.join(CODEX_DIR, "thread_history_1.sqlite"));
  try {
    const row = state.prepare("INSERT INTO threads (id,updated_at_ms,created_at_ms,archived,first_user_message) VALUES (?,?,?,0,?)");
    const ended = history.prepare("INSERT INTO thread_turns VALUES (?,?,?,?,?,?)");
    const sec = Math.floor(now / 1000);
    for (let i = 0; i < 45; i++) {
      const id = "busy-fixture-" + i;
      row.run(id, now - i, now - 50_000, "SENSITIVE_PROMPT");
      ended.run(id, "t1", 1, "completed", sec - 50, sec);
    }
    const busy = await providers.scanCodexAgents(now);
    assert.deepEqual(busy.agents.filter(a => a.isRunning).map(a => a.rawId), [activeId]);
    assert.doesNotMatch(JSON.stringify(busy), /SENSITIVE_PROMPT/);
  } finally {
    history.exec("DELETE FROM thread_turns WHERE thread_id LIKE 'busy-fixture-%'");
    state.exec("DELETE FROM threads WHERE id LIKE 'busy-fixture-%'");
    state.close();
    history.close();
  }

  // Archive idle subagent
  await providers.archiveCodexThread(idleSubId);
  const scan2 = await providers.scanCodexAgents(now + 1000);
  assert.equal(scan2.agents.some((a) => a.rawId === idleSubId), false);
  assert.equal(fs.existsSync(rolloutIdle), true); // archive keeps rollout file

  // Delete idle subagent permanently
  const del = await providers.deleteCodexThread(idleSubId);
  assert.equal(del.ok, true);
  assert.equal(fs.existsSync(rolloutIdle), false);
});

test("Claude discovery finds idle session, supports dismiss (keeps file) and delete (removes file)", async () => {
  const now = Date.now();
  const sessId = "4e008bab-2c40-40b0-9cbb-68ddc79155e9";
  const projDir = path.join(CLAUDE_DIR, "projects", "D--GitHub-demo");
  const jsonlPath = path.join(projDir, `${sessId}.jsonl`);
  const sessDir = path.join(projDir, sessId);
  fs.mkdirSync(sessDir, { recursive: true });
  fs.writeFileSync(path.join(sessDir, "note.txt"), "temp");

  const lines = [
    JSON.stringify({
      type: "user",
      timestamp: new Date(now - 120_000).toISOString(),
      message: { role: "user", content: "Audit Unreal vehicle physics" },
    }),
    JSON.stringify({
      type: "assistant",
      timestamp: new Date(now - 90_000).toISOString(),
      message: {
        role: "assistant",
        model: "claude-opus-4-6",
        stop_reason: "end_turn",
        usage: { input_tokens: 1200, output_tokens: 400 },
        content: [{ type: "text", text: "Completed physics audit." }],
      },
    }),
    JSON.stringify({
      type: "system",
      subtype: "turn_duration",
      timestamp: new Date(now - 89_000).toISOString(),
    }),
  ];
  fs.writeFileSync(jsonlPath, lines.join("\n") + "\n");

  const scan1 = await providers.scanClaudeAgents(now);
  assert.equal(scan1.detected, true);
  const claudeAgent = scan1.agents.find((a) => a.rawId === sessId);
  assert.ok(claudeAgent);
  assert.equal(claudeAgent.provider, "claude");
  assert.equal(claudeAgent.isRunning, false);
  assert.equal(claudeAgent.canArchive, true);
  assert.equal(claudeAgent.canDelete, true);
  assert.equal(claudeAgent.modelDisplay, "Claude Opus 4.6");
  assert.match(claudeAgent.title, /Audit Unreal vehicle physics/);

  // Dismiss keeps transcript on disk but hides from scan
  await providers.archiveClaudeSession(sessId);
  const scan2 = await providers.scanClaudeAgents(now + 1000);
  assert.equal(scan2.agents.some((a) => a.rawId === sessId), false);
  assert.equal(fs.existsSync(jsonlPath), true);

  // Delete removes transcript and sibling session directory
  await providers.deleteClaudeSession(sessId);
  assert.equal(fs.existsSync(jsonlPath), false);
  assert.equal(fs.existsSync(sessDir), false);
});

test("Refuses archiving or deleting active Codex threads and protects non-jsonl paths", async () => {
  const now = Date.now();
  const activeId = "01a20000-0000-7000-8000-000000000101";

  // Active thread from setupCodexDbs must be rejected with 409
  await assert.rejects(
    () => providers.archiveCodexThread(activeId),
    (err) => err && err.statusCode === 409
  );
  await assert.rejects(
    () => providers.deleteCodexThread(activeId),
    (err) => err && err.statusCode === 409
  );

  // Crafted rollout_path pointing at state_5.sqlite must NOT delete the database
  const statePath = path.join(CODEX_DIR, "state_5.sqlite");
  const craftedId = "01a20000-0000-7000-8000-000000000199";
  const sec = Math.floor(now / 1000);
  const sdb = new DatabaseSync(statePath);
  sdb
    .prepare(
      `INSERT INTO threads VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      craftedId,
      statePath,
      sec - 900,
      sec - 600,
      now - 900_000,
      now - 600_000,
      "vscode",
      "openai",
      "gpt-6.3-astra",
      "D:/GitHub/demo",
      "Crafted path test",
      null,
      null,
      "Crafted path test",
      100,
      0,
      null,
      0,
      null,
      null,
      null,
      "main",
      null
    );
  sdb.close();

  const del = await providers.deleteCodexThread(craftedId);
  assert.equal(del.ok, true);
  assert.equal(fs.existsSync(statePath), true);
});

test("Refuses deleting active Claude sessions or parents with running subagents, and supports unmarkDismissed", async () => {
  const now = Date.now();
  const parentId = "5e008bab-2c40-40b0-9cbb-68ddc79155f1";
  const projDir = path.join(CLAUDE_DIR, "projects", "D--GitHub-demo");
  const parentJsonl = path.join(projDir, `${parentId}.jsonl`);
  const subDir = path.join(projDir, parentId, "subagents");
  const subJsonl = path.join(subDir, "agent-running123.jsonl");
  fs.mkdirSync(subDir, { recursive: true });

  // Parent is idle (turn completed 2 minutes ago)
  fs.writeFileSync(
    parentJsonl,
    [
      JSON.stringify({
        type: "user",
        timestamp: new Date(now - 180_000).toISOString(),
        message: { role: "user", content: "Parent idle task" },
      }),
      JSON.stringify({
        type: "system",
        subtype: "turn_duration",
        timestamp: new Date(now - 120_000).toISOString(),
      }),
    ].join("\n") + "\n"
  );
  // Nested subagent is actively running right now
  fs.writeFileSync(
    subJsonl,
    JSON.stringify({
      type: "user",
      timestamp: new Date(now - 2000).toISOString(),
      message: { role: "user", content: "Running subagent" },
    }) + "\n"
  );

  await providers.scanClaudeAgents(now);

  // Deleting parent must be blocked because nested subagent is still running
  await assert.rejects(
    () => providers.deleteClaudeSession(parentId),
    (err) => err && err.statusCode === 409
  );
  assert.equal(fs.existsSync(parentJsonl), true);
  assert.equal(fs.existsSync(subJsonl), true);

  // Mark subagent finished -> now dismiss & unmarkDismissed work cleanly
  fs.appendFileSync(
    subJsonl,
    JSON.stringify({
      type: "system",
      subtype: "turn_duration",
      timestamp: new Date(now - 1000).toISOString(),
    }) + "\n"
  );

  await providers.archiveClaudeSession(parentId);
  const scanHidden = await providers.scanClaudeAgents(now + 500);
  assert.equal(scanHidden.agents.some((a) => a.rawId === parentId), false);

  await providers.unmarkDismissed("claude", parentId);
  const scanRestored = await providers.scanClaudeAgents(now + 1000);
  assert.equal(scanRestored.agents.some((a) => a.rawId === parentId), true);
});

test("archiveCodexThread falls back cleanly when state_5.sqlite lacks archived_at column", async () => {
  const now = Date.now();
  const statePath = path.join(CODEX_DIR, "state_5.sqlite");
  const histPath = path.join(CODEX_DIR, "thread_history_1.sqlite");
  fs.rmSync(statePath, { force: true });
  fs.rmSync(histPath, { force: true });

  const oldId = "01a20000-0000-7000-8000-000000000201";
  const sec = Math.floor(now / 1000);
  const sdb = new DatabaseSync(statePath);
  sdb.exec(`
    CREATE TABLE threads (
      id TEXT PRIMARY KEY, rollout_path TEXT, created_at INTEGER, updated_at INTEGER,
      created_at_ms INTEGER, updated_at_ms INTEGER, archived INTEGER
    );
  `);
  sdb
    .prepare(`INSERT INTO threads VALUES (?,?,?,?,?,?,?)`)
    .run(oldId, null, sec - 900, sec - 600, now - 900_000, now - 600_000, 0);
  sdb.close();

  const res = await providers.archiveCodexThread(oldId);
  assert.equal(res.ok, true);

  const verifyDb = new DatabaseSync(statePath, { readOnly: true });
  const row = verifyDb.prepare("SELECT archived FROM threads WHERE id = ?").get(oldId);
  verifyDb.close();
  assert.equal(row.archived, 1);
});
