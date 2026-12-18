/**
 * Citadel of Agents — Frontend App Controller (SSE Live Feed + Demo Multiverse Mode).
 */

import { CitadelWorld, ROOMS } from "./world.js";
import {
  assignCharacter,
  BUTTERBOT_CAST,
  CAST,
  drawCharacter,
  getCharacterAvatarUrl,
  MEESEEKS_CAST,
  onSpritesReady,
  preloadSprites,
} from "./sprites.js";
import { CitadelSFX } from "./sfx.js";
import { withCodex } from "./roster.mjs";

const canvas = document.getElementById("citadel-canvas");
const sfx = new CitadelSFX();

const state = {
  mode: "live", // 'live' | 'demo'
  drawerTab: "roster", // 'roster' | 'inspector' | 'feed'
  filter: "all", // 'all' | 'running' | 'meeseeks'
  providerFilter: "all", // 'all' | 'antigravity' | 'codex' | 'claude'
  selectedId: null,
  pendingKillAgent: null,
  busyAgentIds: new Set(),
  liveSnapshot: null,
  demoSnapshot: null,
  demoTimer: null,
  sse: null,
  toastTimer: null,
  drawerTimer: null,
  resizeTimer: null,
};

const ALLOWED_STEP_STATUSES = new Set([
  "pending",
  "in_progress",
  "done",
  "skipped",
  "failed",
]);

const els = {
  metricRunning: document.getElementById("metric-running"),
  metricMeeseeks: document.getElementById("metric-meeseeks"),
  metricTotal: document.getElementById("metric-total"),
  metricLink: document.getElementById("metric-link"),
  drawer: document.getElementById("drawer"),
  drawerBody: document.getElementById("drawer-body"),
  toast: document.getElementById("toast"),
  roomSelect: document.getElementById("room-select"),
  btnFit: document.getElementById("btn-fit"),
  btnSound: document.getElementById("btn-sound"),
  btnUpdate: document.getElementById("btn-update"),
  btnCast: document.getElementById("btn-cast"),
  castModal: document.getElementById("cast-modal"),
  castGrid: document.getElementById("cast-grid"),
  btnCloseCast: document.getElementById("btn-close-cast"),
  updateModal: document.getElementById("update-modal"),
  updateMeta: document.getElementById("update-meta"),
  updateNote: document.getElementById("update-note"),
  updateCommits: document.getElementById("update-commits"),
  btnCloseUpdate: document.getElementById("btn-close-update"),
  btnCancelUpdate: document.getElementById("btn-cancel-update"),
  btnRecheckUpdate: document.getElementById("btn-recheck-update"),
  btnApplyUpdate: document.getElementById("btn-apply-update"),
  updateScreen: document.getElementById("update-screen"),
  updateScreenVersion: document.getElementById("update-screen-version"),
  btnDrawer: document.getElementById("btn-drawer"),
  btnDispatch: document.getElementById("btn-dispatch"),
  btnRefresh: document.getElementById("btn-refresh"),
  modal: document.getElementById("dispatch-modal"),
  dispatchForm: document.getElementById("dispatch-form"),
  btnCloseModal: document.getElementById("btn-close-modal"),
  btnCancelModal: document.getElementById("btn-cancel-modal"),
  killModal: document.getElementById("kill-modal"),
  killProviderBadge: document.getElementById("kill-provider-badge"),
  killAgentTitle: document.getElementById("kill-agent-title"),
  killWarningText: document.getElementById("kill-warning-text"),
  btnCloseKill: document.getElementById("btn-close-kill"),
  btnCancelKill: document.getElementById("btn-cancel-kill"),
  btnArchiveInstead: document.getElementById("btn-archive-instead"),
  btnConfirmKill: document.getElementById("btn-confirm-kill"),
  filterButtons: document.querySelectorAll("[data-filter]"),
  tabButtons: document.querySelectorAll("[data-tab]"),
};

function agentProvider(agent) {
  const p = agent?.provider || agent?.source || "antigravity";
  if (p === "codex" || p === "claude" || p === "antigravity") return p;
  return "antigravity";
}

function providerDisplayLabel(provider) {
  if (provider === "codex") return "Codex";
  if (provider === "claude") return "Claude";
  return "Gemini";
}

function isAgentIdle(agent) {
  return Boolean(
    agent && !agent.isRunning && agent.runState !== "RUN_STATE_CANCELLING"
  );
}

function providerBadgeHtml(agent) {
  const prov = agentProvider(agent);
  const label = agent.providerLabel || providerDisplayLabel(prov);
  return `<span class="provider-badge ${prov}">${escapeHtml(label)}</span>`;
}

function showToast(msg, ms = 2600) {
  els.toast.textContent = msg;
  els.toast.classList.add("visible");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast.classList.remove("visible");
  }, ms);
}

const world = new CitadelWorld(canvas, {
  onSelectAgent(agent) {
    sfx.playClick();
    state.selectedId = agent ? agent.id : null;
    if (agent) {
      setDrawerTab("inspector");
      if (els.drawer.classList.contains("collapsed")) {
        toggleDrawer(false);
      }
    }
    renderDrawer();
  },
  onMeeseeksBoxClick() {
    sfx.playMeeseeksPop();
    showToast("I'm Mr. Meeseeks, look at me! Showing subagent squad.");
    setFilter(state.filter === "meeseeks" ? "all" : "meeseeks");
  },
  onCruiserClick() {
    sfx.playPortal();
    showToast("Space Cruiser plasma drive engaged. Keep Summer safe.");
  },
  onAgentSpawned(agent, isSub) {
    if (isSub) sfx.playMeeseeksPop();
    else sfx.playPortal();
  },
  onPortalJump() {
    sfx.playPortal();
  },
});

function currentSnapshot() {
  return state.mode === "demo" ? state.demoSnapshot : state.liveSnapshot;
}

function formatAge(iso) {
  if (!iso) return "unknown";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "unknown";
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 10) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function reconcileKillModal(snap) {
  if (!state.pendingKillAgent || els.killModal.hidden) return;
  const fresh = (snap.agents || []).find((a) => a.id === state.pendingKillAgent.id);
  if (!fresh) {
    const title = state.pendingKillAgent.title;
    closeKillModal();
    showToast(`"${title}" is no longer in the Citadel roster.`);
    return;
  }
  if (!isAgentIdle(fresh)) {
    closeKillModal();
    showToast(`"${fresh.title}" became active — deletion cancelled.`);
    return;
  }
  state.pendingKillAgent = fresh;
  els.killAgentTitle.textContent = fresh.title;
}

function applySnapshot(snap) {
  if (!snap) return;
  world.syncSnapshot(snap);
  reconcileKillModal(snap);
  renderTopbar(snap);
  renderDrawer();
}

function renderTopbar(snap) {
  const st = snap.stats || {};
  const runningTotal = Number(st.runningTotal) || 0;
  els.metricRunning.textContent = String(runningTotal);
  els.metricMeeseeks.textContent = String(st.runningMeeseeks ?? st.meeseeksCount ?? 0);
  els.metricTotal.textContent = String(st.mainChats ?? 0);
  document.title =
    runningTotal > 0 ? `(${runningTotal}) Citadel of Agents` : "Citadel of Agents";
  if (els.btnDispatch) {
    els.btnDispatch.hidden = state.mode !== "demo" && !snap.rpcConnected;
  }
  renderUpdatePill(snap.update);
  if (state.mode === "demo") {
    els.metricLink.textContent = "Multiverse simulation";
  } else if (snap.providers) {
    const activeSources = [];
    if (snap.providers.antigravity?.connected) activeSources.push("Gemini");
    else activeSources.push("Gemini (local)");
    if (snap.providers.codex?.detected) activeSources.push(snap.providers.codex.connected ? "Codex" : "Codex (limited)");
    else activeSources.push("Codex offline");
    if (snap.providers.claude?.detected) activeSources.push("Claude");
    els.metricLink.textContent = activeSources.join(" · ");
  } else {
    const rpc = snap.rpcConnected ? "Antigravity" : "Local scan";
    els.metricLink.textContent = snap.codex?.connected ? rpc + " + Codex" : rpc + " · Codex offline";
  }
}

function setProviderFilter(provider) {
  state.providerFilter = provider || "all";
  world.setProviderFilter(state.providerFilter);
  renderDrawer();
}

function setFilter(mode) {
  state.filter = mode;
  world.setFilter(mode);
  els.filterButtons.forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.filter === mode ? "true" : "false");
  });
  renderDrawer();
}

function setDrawerTab(tab) {
  state.drawerTab = tab;
  els.tabButtons.forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.tab === tab ? "true" : "false");
  });
  renderDrawer();
}

function toggleDrawer(forceCollapsed) {
  const collapse =
    typeof forceCollapsed === "boolean"
      ? forceCollapsed
      : !els.drawer.classList.contains("collapsed");
  els.drawer.classList.toggle("collapsed", collapse);
  els.btnDrawer.setAttribute("aria-pressed", collapse ? "false" : "true");
  clearTimeout(state.drawerTimer);
  state.drawerTimer = setTimeout(() => {
    world.resize();
    if (els.roomSelect.value === "all" && !world.followAgentId) {
      world.fitWorld();
    }
  }, 220);
}

function renderDrawer() {
  const snap = currentSnapshot();
  if (!snap) {
    els.drawerBody.innerHTML = `<p class="inspector-empty">Opening portal to local Antigravity sessions...</p>`;
    return;
  }

  if (state.drawerTab === "roster") {
    renderRosterTab(snap);
  } else if (state.drawerTab === "inspector") {
    renderInspectorTab(snap);
  } else {
    renderFeedTab(snap);
  }
}

function renderRosterTab(snap) {
  const allAgents = snap.agents || [];
  const counts = {
    all: allAgents.length,
    antigravity: 0,
    codex: 0,
    claude: 0,
  };
  for (const a of allAgents) {
    const p = agentProvider(a);
    counts[p] = (counts[p] || 0) + 1;
  }

  const list = allAgents.filter((a) => {
    if (state.providerFilter !== "all" && agentProvider(a) !== state.providerFilter) {
      return false;
    }
    if (state.filter === "running") return a.isRunning;
    if (state.filter === "meeseeks") return a.isSubagent;
    return true;
  });

  const providerBar = `
    <div class="provider-filter-bar" role="group" aria-label="Filter by agent provider">
      <button type="button" class="provider-pill" data-provider="all" aria-pressed="${state.providerFilter === "all"}">All (${counts.all})</button>
      <button type="button" class="provider-pill" data-provider="antigravity" aria-pressed="${state.providerFilter === "antigravity"}">Gemini (${counts.antigravity})</button>
      <button type="button" class="provider-pill" data-provider="codex" aria-pressed="${state.providerFilter === "codex"}">Codex (${counts.codex})</button>
      <button type="button" class="provider-pill" data-provider="claude" aria-pressed="${state.providerFilter === "claude"}">Claude (${counts.claude})</button>
    </div>
  `;

  if (list.length === 0) {
    const emptyMsg =
      counts.all === 0
        ? "Watching ~/.gemini/antigravity, ~/.codex, and ~/.claude automatically — start an agent in Gemini, Codex, or Claude Code and it will portal in here live."
        : "No agents match this filter right now. Try switching back to All.";
    els.drawerBody.innerHTML = `
      <div class="roster-header-bar">
        <h2 class="section-title">Citadel Roster (0)</h2>
      </div>
      ${providerBar}
      <p class="inspector-empty">${emptyMsg}</p>
    `;
    bindRosterProviderButtons();
    return;
  }

  const rows = list
    .map((a) => {
      const cast = assignCharacter(a);
      const prov = agentProvider(a);
      const roomName = ROOMS[a.room]?.name || "Citadel";
      const idle = isAgentIdle(a);
      const busy = state.busyAgentIds.has(a.id);
      const stateCls =
        a.runState === "RUN_STATE_CANCELLING"
          ? "danger"
          : a.isRunning
            ? a.isSubagent
              ? "meeseeks"
              : "running"
            : "idle";
      const stateText =
        a.runState === "RUN_STATE_CANCELLING"
          ? "Cancelling"
          : a.isRunning
            ? "Active"
            : escapeHtml(a.status || "Idle");
      const selCls = a.id === state.selectedId ? "selected" : "";
      const stepsDone = Number(a.stepsDone) || 0;
      const stepsTotal = Number(a.stepsTotal) || 0;
      const stepSummary =
        stepsTotal > 0 ? ` · ${stepsDone}/${stepsTotal} steps` : "";

      const archiveLabel = prov === "claude" ? "Dismiss" : "Archive";
      const archiveTip =
        prov === "claude"
          ? "Hide from Citadel roster (keeps Claude transcript on disk)"
          : prov === "codex"
            ? "Archive thread in Codex & remove from Citadel"
            : "Archive conversation in Antigravity & remove from Citadel";
      const canDelete =
        state.mode === "demo" ||
        a.canDelete !== false;
      const deleteTip = canDelete
        ? "Permanently delete this idle session (asks for confirmation)"
        : "Permanent delete requires Antigravity ConversationService connection";

      const idleControls = idle
        ? `
          <div class="roster-actions">
            <button type="button" class="roster-btn" data-archive-id="${escapeHtml(a.id)}" title="${escapeHtml(archiveTip)}" ${busy ? "disabled" : ""}>${busy ? "Working..." : archiveLabel}</button>
            <button type="button" class="roster-btn danger" data-delete-id="${escapeHtml(a.id)}" title="${escapeHtml(deleteTip)}" ${busy || !canDelete ? "disabled" : ""}>Delete</button>
          </div>`
        : "";

      const avatarUrl = getCharacterAvatarUrl(cast.key, {
        size: 44,
        working: Boolean(a.isRunning),
        stressed: a.runState === "RUN_STATE_CANCELLING",
      });
      const avatarImgHtml = avatarUrl
        ? `<img class="agent-avatar" src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(cast.name)}" width="38" height="38" />`
        : `<div class="agent-avatar" aria-hidden="true"></div>`;

      return `
        <li class="roster-row ${selCls}" data-agent-id="${escapeHtml(a.id)}">
          <div class="roster-row-body">
            ${avatarImgHtml}
            <div class="roster-content">
              <div class="roster-row-top">
                <div class="roster-title-wrap">
                  ${providerBadgeHtml(a)}
                  <span class="roster-name">${escapeHtml(a.title)}</span>
                </div>
                <span class="roster-state ${stateCls}">${stateText}</span>
              </div>
              <div class="roster-meta">
                <span>${escapeHtml(cast.name)} · ${escapeHtml(roomName)}</span>
                <span>${escapeHtml(formatAge(a.updateTime))}${stepSummary}</span>
              </div>
              <div class="roster-focus">${escapeHtml(a.bubbleText || "")}</div>
              ${idleControls}
            </div>
          </div>
        </li>
      `;
    })
    .join("");

  els.drawerBody.innerHTML = `
    <div class="roster-header-bar">
      <h2 class="section-title">Citadel Roster (${list.length})</h2>
    </div>
    ${providerBar}
    <ul class="roster-list">${rows}</ul>
  `;

  bindRosterProviderButtons();

  els.drawerBody.querySelectorAll("[data-archive-id]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const id = btn.dataset.archiveId;
      const agent = allAgents.find((x) => x.id === id);
      if (agent) await archiveAgent(agent);
    });
  });

  els.drawerBody.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.dataset.deleteId;
      const agent = allAgents.find((x) => x.id === id);
      if (agent) openKillModal(agent);
    });
  });

  els.drawerBody.querySelectorAll(".roster-row").forEach((el) => {
    el.addEventListener("click", () => {
      const id = el.dataset.agentId;
      state.selectedId = id;
      world.focusAgent(id, true);
      setDrawerTab("inspector");
      sfx.playClick();
    });
  });
}

function bindRosterProviderButtons() {
  els.drawerBody.querySelectorAll("[data-provider]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.playClick();
      setProviderFilter(btn.dataset.provider);
    });
  });
}

function renderInspectorTab(snap) {
  const agent = (snap.agents || []).find((a) => a.id === state.selectedId);
  if (!agent) {
    els.drawerBody.innerHTML = `
      <h2 class="section-title">Portal Scanner</h2>
      <p class="inspector-empty">Click any character in the Citadel or pick a conversation in the Roster to inspect live steps, tools, and Meeseeks subagents.</p>
    `;
    return;
  }

  const cast = assignCharacter(agent);
  const roomName = ROOMS[agent.room]?.name || "Citadel";
  const children = (snap.agents || []).filter((a) => a.parentId === agent.id);
  const parent = agent.parentId
    ? (snap.agents || []).find((a) => a.id === agent.parentId)
    : null;

  const stepsDone = Number(agent.stepsDone) || 0;
  const stepsTotal = Number(agent.stepsTotal) || 0;
  const stepsHtml =
    agent.steps && agent.steps.length > 0
      ? `
      <div class="inspector-block">
        <h3 class="block-heading">Mission checklist (${stepsDone}/${stepsTotal})</h3>
        <ul class="steps-list">
          ${agent.steps
            .map((s) => {
              const safeStatus = ALLOWED_STEP_STATUSES.has(s.status)
                ? s.status
                : "pending";
              const mark =
                safeStatus === "done"
                  ? "✓"
                  : safeStatus === "in_progress"
                    ? "▶"
                    : safeStatus === "failed"
                      ? "✕"
                      : "○";
              return `<li class="step-item ${safeStatus}"><span class="step-mark">${mark}</span><span>${escapeHtml(s.title)}</span></li>`;
            })
            .join("")}
        </ul>
      </div>`
      : "";

  const subHtml =
    children.length > 0
      ? `
      <div class="inspector-block">
        <h3 class="block-heading">Summoned Meeseeks (${children.length})</h3>
        <ul class="roster-list">
          ${children
            .map(
              (c) => `
            <li class="roster-row" data-jump-id="${escapeHtml(c.id)}">
              <div class="roster-row-top">
                <span class="roster-name">${escapeHtml(c.title)}</span>
                <span class="roster-state ${c.isRunning ? "meeseeks" : "idle"}">${c.isRunning ? "Active" : escapeHtml(c.status || "Idle")}</span>
              </div>
              <div class="roster-focus">${escapeHtml(c.bubbleText || "")}</div>
            </li>`
            )
            .join("")}
        </ul>
      </div>`
      : "";

  const parentHtml = parent
    ? `<button type="button" class="action-link" data-jump-id="${escapeHtml(parent.id)}">Jump to parent Rick</button>`
    : "";

  const recentHtml =
    agent.recentEvents && agent.recentEvents.length > 0
      ? `
      <div class="inspector-block">
        <h3 class="block-heading">Recent tool activity</h3>
        <ul class="feed-list">
          ${agent.recentEvents
            .slice(0, 8)
            .map(
              (ev) => `
            <li class="feed-item">
              <div class="feed-top">
                <span class="feed-agent">${escapeHtml(ev.tool || "step")}</span>
                <span class="feed-time">${escapeHtml(formatAge(ev.at))}</span>
              </div>
              <div class="feed-label ${ev.isError ? "err" : ""}">${escapeHtml(ev.label)}</div>
            </li>`
            )
            .join("")}
        </ul>
      </div>`
      : "";

  const prov = agentProvider(agent);
  const idle = isAgentIdle(agent);
  const busy = state.busyAgentIds.has(agent.id);
  const isLiveWritable = state.mode === "live" && snap.rpcConnected &&
    prov === "antigravity" && !agent.isSubagent;
  const canDelete = state.mode === "demo" || agent.canDelete !== false;
  const archiveLabel = prov === "claude" ? "Dismiss" : "Archive";
  const tokK = ((Number(agent.tokens?.total) || 0) / 1000).toFixed(1);
  const stepCount = Number(agent.stepCount) || 0;

  const inspectorAvatar = getCharacterAvatarUrl(cast.key, {
    size: 64,
    working: Boolean(agent.isRunning),
    stressed: agent.runState === "RUN_STATE_CANCELLING",
  });
  const inspectorAvatarHtml = inspectorAvatar
    ? `<img class="inspector-avatar" src="${escapeHtml(inspectorAvatar)}" alt="${escapeHtml(cast.name)}" width="54" height="54" />`
    : `<div class="inspector-avatar" aria-hidden="true"></div>`;

  els.drawerBody.innerHTML = `
    <div class="inspector-head">
      <div class="inspector-head-row">
        ${inspectorAvatarHtml}
        <div style="min-width:0;flex:1 1 auto;">
          <div class="roster-title-wrap" style="margin-bottom:4px;">
            ${providerBadgeHtml(agent)}
            <h2 class="inspector-title" style="margin:0;">${escapeHtml(agent.title)}</h2>
          </div>
          <div class="inspector-sub">${escapeHtml(cast.name)} · ${escapeHtml(roomName)} · ${escapeHtml(agent.modelDisplay)}</div>
        </div>
      </div>
      <div class="inspector-actions">
        <button type="button" class="action-link" id="act-follow">Follow camera</button>
        <button type="button" class="action-link" id="act-copy">Copy ID</button>
        ${parentHtml}
        ${isLiveWritable ? `<button type="button" class="action-link" id="act-pin">${agent.pinned ? "Unpin" : "Pin"}</button>` : ""}
        ${isLiveWritable ? `<button type="button" class="action-link" id="act-rename">Rename</button>` : ""}
        ${idle ? `<button type="button" class="action-link" id="act-archive" ${busy ? "disabled" : ""}>${busy ? "Working..." : archiveLabel}</button>` : ""}
        ${idle ? `<button type="button" class="action-link danger" id="act-delete" ${busy || !canDelete ? "disabled" : ""}>Delete</button>` : ""}
      </div>
    </div>

    <div class="inspector-block">
      <h3 class="block-heading">Current focus</h3>
      <p class="focus-text">${escapeHtml(agent.focus || agent.bubbleText || "Idle")}</p>
    </div>

    <div class="inspector-block">
      <div class="kv-grid">
        <div><div class="kv-label">Status</div><div class="kv-val">${agent.runState === "RUN_STATE_CANCELLING" ? "Cancelling" : agent.isRunning ? "Running" : escapeHtml(agent.status || "Idle")}</div></div>
        <div><div class="kv-label">Updated</div><div class="kv-val">${escapeHtml(formatAge(agent.updateTime))}</div></div>
        <div><div class="kv-label">Transcript steps</div><div class="kv-val">${stepCount}</div></div>
        <div><div class="kv-label">Recent tokens</div><div class="kv-val">${tokK}k</div></div>
      </div>
    </div>

    ${stepsHtml}
    ${subHtml}
    ${recentHtml}
  `;

  els.drawerBody.querySelector("#act-follow")?.addEventListener("click", () => {
    world.focusAgent(agent.id, true);
    showToast(`Camera locked onto ${cast.name}`);
  });

  els.drawerBody.querySelector("#act-copy")?.addEventListener("click", () => {
    navigator.clipboard?.writeText(agent.rawId || agent.id).catch(() => {});
    showToast(`Copied conversation ID ${agent.id.slice(0, 8)}...`);
  });

  els.drawerBody.querySelector("#act-pin")?.addEventListener("click", async () => {
    await updateConversation(agent.id, { pinned: !agent.pinned });
  });

  els.drawerBody.querySelector("#act-rename")?.addEventListener("click", async () => {
    const next = window.prompt("New conversation title:", agent.title);
    if (next && next.trim()) {
      await updateConversation(agent.id, { title: next.trim() });
    }
  });

  els.drawerBody.querySelector("#act-archive")?.addEventListener("click", async () => {
    await archiveAgent(agent);
  });

  els.drawerBody.querySelector("#act-delete")?.addEventListener("click", () => {
    openKillModal(agent);
  });

  els.drawerBody.querySelectorAll("[data-jump-id]").forEach((el) => {
    el.addEventListener("click", () => {
      const targetId = el.dataset.jumpId;
      state.selectedId = targetId;
      world.focusAgent(targetId, true);
      renderDrawer();
    });
  });
}

function renderFeedTab(snap) {
  const feed = snap.feed || [];
  if (feed.length === 0) {
    els.drawerBody.innerHTML = `
      <h2 class="section-title">Multiverse Feed</h2>
      <p class="inspector-empty">Waiting for tool events across active dimensions...</p>
    `;
    return;
  }

  const items = feed
    .map(
      (ev) => `
      <li class="feed-item" data-agent-id="${escapeHtml(ev.agentId)}">
        <div class="feed-top">
          <span class="feed-agent">${escapeHtml(ev.agentTitle)}</span>
          <span class="feed-time">${escapeHtml(formatAge(ev.at))}</span>
        </div>
        <div class="feed-label ${ev.isError ? "err" : ""}">${escapeHtml(ev.label)}</div>
      </li>`
    )
    .join("");

  els.drawerBody.innerHTML = `
    <h2 class="section-title">Multiverse Activity Feed</h2>
    <ul class="feed-list">${items}</ul>
  `;

  els.drawerBody.querySelectorAll(".feed-item").forEach((el) => {
    el.addEventListener("click", () => {
      const id = el.dataset.agentId;
      state.selectedId = id;
      world.focusAgent(id, true);
      setDrawerTab("inspector");
    });
  });
}

async function updateConversation(id, annotations) {
  try {
    const res = await fetch(`/api/conversations/${encodeURIComponent(id)}/update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(annotations),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    showToast("Conversation updated in Citadel.");
  } catch (err) {
    showToast(`Portal glitch: ${err.message}`, 3600);
  }
}

function removeDemoAgent(agentId) {
  if (!state.demoSnapshot) return;
  state.demoSnapshot.agents = state.demoSnapshot.agents.filter(
    (a) => a.id !== agentId
  );
  const agents = state.demoSnapshot.agents;
  state.demoSnapshot.stats = {
    ...state.demoSnapshot.stats,
    totalAgents: agents.length,
    mainChats: agents.filter((a) => !a.isSubagent).length,
    meeseeksCount: agents.filter((a) => a.isSubagent).length,
    runningTotal: agents.filter((a) => a.isRunning).length,
    runningMeeseeks: agents.filter((a) => a.isRunning && a.isSubagent).length,
  };
  if (state.selectedId === agentId) {
    state.selectedId = null;
    world.setSelectedAgent(null);
  }
  applySnapshot(state.demoSnapshot);
}

async function archiveAgent(agent) {
  if (!agent || !isAgentIdle(agent) || state.busyAgentIds.has(agent.id)) {
    return;
  }
  const prov = agentProvider(agent);
  const verb = prov === "claude" ? "Dismissed" : "Archived";

  if (state.mode === "demo") {
    world.vanishAgent(agent.id, "#38d9f5");
    sfx.playVanish();
    removeDemoAgent(agent.id);
    showToast(`${verb} "${agent.title}" (simulation).`);
    return;
  }

  state.busyAgentIds.add(agent.id);
  renderDrawer();
  try {
    const res = await fetch(`/api/agents/${encodeURIComponent(agent.id)}/archive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    world.vanishAgent(agent.id, "#38d9f5");
    sfx.playVanish();
    if (state.selectedId === agent.id) {
      state.selectedId = null;
      world.setSelectedAgent(null);
    }
    if (data.snapshot) acceptFrame(data.snapshot);
    showToast(`${verb} "${agent.title}" from Citadel.`);
  } catch (err) {
    showToast(`Archive failed: ${err.message}`, 4000);
  } finally {
    state.busyAgentIds.delete(agent.id);
    renderDrawer();
  }
}

async function deleteAgent(agent) {
  if (!agent || !isAgentIdle(agent) || state.busyAgentIds.has(agent.id)) {
    return;
  }

  if (state.mode === "demo") {
    world.vanishAgent(agent.id, "#ff4f6d");
    sfx.playVanish();
    removeDemoAgent(agent.id);
    showToast(`Deleted "${agent.title}" (simulation).`);
    return;
  }

  state.busyAgentIds.add(agent.id);
  renderDrawer();
  try {
    const res = await fetch(`/api/agents/${encodeURIComponent(agent.id)}/delete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    world.vanishAgent(agent.id, "#ff4f6d");
    sfx.playVanish();
    if (state.selectedId === agent.id) {
      state.selectedId = null;
      world.setSelectedAgent(null);
    }
    if (data.snapshot) acceptFrame(data.snapshot);
    showToast(data.note || `Permanently deleted "${agent.title}".`, 3400);
  } catch (err) {
    showToast(`Delete failed: ${err.message}`, 4200);
  } finally {
    state.busyAgentIds.delete(agent.id);
    renderDrawer();
  }
}

function openKillModal(agent) {
  if (
    !agent ||
    !isAgentIdle(agent) ||
    state.busyAgentIds.has(agent.id) ||
    (state.mode !== "demo" && agent.canDelete === false)
  ) {
    return;
  }
  state.pendingKillAgent = agent;
  const prov = agentProvider(agent);
  const label = agent.providerLabel || providerDisplayLabel(prov);
  els.killProviderBadge.className = `provider-badge ${prov}`;
  els.killProviderBadge.textContent = label;
  els.killAgentTitle.textContent = agent.title;

  if (prov === "codex") {
    els.killWarningText.textContent =
      "Permanently removes this idle Codex thread from state_5.sqlite and deletes its rollout log. This cannot be undone.";
    els.btnArchiveInstead.textContent = "Archive instead";
  } else if (prov === "claude") {
    els.killWarningText.textContent =
      "Permanently deletes this idle Claude Code session transcript (.jsonl) from disk. This cannot be undone.";
    els.btnArchiveInstead.textContent = "Dismiss instead";
  } else {
    els.killWarningText.textContent =
      "Permanently deletes this idle Antigravity conversation and all of its contents via ConversationService. This cannot be undone.";
    els.btnArchiveInstead.textContent = "Archive instead";
  }

  els.btnConfirmKill.disabled = false;
  els.btnConfirmKill.textContent = "Delete permanently";
  els.killModal.hidden = false;
  els.btnCancelKill.focus();
}

function closeKillModal() {
  state.pendingKillAgent = null;
  els.killModal.hidden = true;
}

// An open EventSource can silently stop receiving frames after sleep. Only
// a fresh server timestamp counts. Never display an old roster as live.
let lastFrame = 0;
let generation = 0;

async function acceptFrame(snap) {
  const timestamp = Date.parse(snap?.serverTime);
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) >= 10_000 ||
      timestamp <= lastFrame || !Array.isArray(snap.agents)) return;
  lastFrame = timestamp;
  const frame = ++generation;
  // A Citadel launched before the server upgrade can keep its RPC session.
  // The first combined SSE frame permanently bypasses the transitional file.
  if (!snap.codex) {
    let sample = null;
    try {
      const res = await fetch("/codex-live.json", { cache: "no-store", signal: AbortSignal.timeout(1500) });
      if (res.ok) sample = await res.json();
    } catch { /* marked offline below */ }
    if (frame !== generation) return;
    snap = withCodex(snap, sample);
  }
  state.liveSnapshot = snap;
  if (state.mode === "live") applySnapshot(snap);
}

function connectLive() {
  state.sse?.close();
  const sse = state.sse = new EventSource("/api/stream");
  sse.addEventListener("snapshot", (ev) => {
    if (sse !== state.sse) return;
    try { acceptFrame(JSON.parse(ev.data)); } catch { /* retry on the next frame */ }
  });
  sse.onerror = () => {
    if (sse === state.sse && state.mode === "live") els.metricLink.textContent = "Reconnecting…";
  };
  fetch("/api/state", { cache: "no-store", signal: AbortSignal.timeout(4000) })
    .then(res => res.ok && res.json())
    .then(snap => { if (sse === state.sse && snap) return acceptFrame(snap); })
    .catch(() => {}); // SSE retries independently.
}

let lastRetry = 0;
function checkStream() {
  if (state.mode === "demo") return;
  const now = Date.now();
  if (Math.abs(now - lastFrame) < 10_000 || now - lastRetry < 5000) return;
  lastRetry = now;
  ++generation;
  lastFrame = 0;
  state.liveSnapshot = { agents: [], stats: {}, feed: [] };
  if (state.mode === "live") {
    applySnapshot(state.liveSnapshot);
    els.metricLink.textContent = "Stale · reconnecting…";
    els.metricRunning.textContent = els.metricTotal.textContent = els.metricMeeseeks.textContent = "–";
  }
  connectLive();
}
const watchdog = setInterval(checkStream, 5000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkStream(); });

// --- Fun Multiverse Chaos Simulator (optional toggle alongside Live Mode) ---
function createDemoSnapshot() {
  const now = new Date().toISOString();
  const agents = [
    {
      id: "demo-rick-c137",
      provider: "antigravity",
      providerLabel: "Gemini",
      isSelf: true,
      isSubagent: false,
      parentId: null,
      title: "Portal Gun Physics Rewrite",
      runState: "RUN_STATE_RUNNING",
      isRunning: true,
      room: "garage",
      bubbleText: "Editing PortalFluidSolver.cpp",
      focus: "Calibrating interdimensional portal shader math",
      modelDisplay: "Gemini 4 Neon (High)",
      steps: [
        { title: "Audit portal shader math", status: "done" },
        { title: "Rewrite green spiral noise", status: "in_progress" },
        { title: "Verify 120fps frame pacing", status: "pending" },
      ],
      stepsDone: 1,
      stepsTotal: 3,
      stepCount: 48,
      tokens: { total: 64200 },
      updateTime: now,
      recentEvents: [
        { at: now, tool: "edit_file", label: "Editing PortalFluidSolver.cpp" },
        { at: now, tool: "run_command", label: "Terminal: Shader compilation check" },
      ],
    },
    {
      id: "demo-morty-prime",
      provider: "codex",
      providerLabel: "Codex",
      isSubagent: false,
      parentId: null,
      title: "Auto Graphics Tier Benchmark",
      runState: "RUN_STATE_RUNNING",
      isRunning: true,
      room: "bunker",
      bubbleText: "Terminal: Running GPU sweep benchmark",
      focus: "Benchmarking 4K scalability tiers on RTX GPU",
      modelDisplay: "GPT-6.3 Astra",
      steps: [
        { title: "Detect adapter VRAM", status: "done" },
        { title: "Run frame-time benchmark", status: "in_progress" },
        { title: "Persist user settings", status: "pending" },
      ],
      stepsDone: 1,
      stepsTotal: 3,
      stepCount: 31,
      tokens: { total: 41800 },
      updateTime: now,
      recentEvents: [
        { at: now, tool: "run_command", label: "Terminal: GPU frame time capture" },
      ],
    },
    {
      id: "demo-pickle-rick",
      isSubagent: false,
      parentId: null,
      title: "3D Powerup Mesh Polish Batch",
      runState: "RUN_STATE_RUNNING",
      isRunning: true,
      room: "portal_nexus",
      bubbleText: "Summoning Meeseeks: Close-Up QA Critic",
      focus: "Running Two-Gate 4K QA across powerup assets",
      modelDisplay: "Gemini 4 Neon (XHigh)",
      steps: [
        { title: "Generate H3.5 base mesh", status: "done" },
        { title: "Surgical buckle cleanup", status: "done" },
        { title: "Pass zero-memory QA gate", status: "in_progress" },
      ],
      stepsDone: 2,
      stepsTotal: 3,
      stepCount: 112,
      tokens: { total: 128400 },
      updateTime: now,
      recentEvents: [
        { at: now, tool: "invoke_subagent", label: "Summoning Meeseeks: Close-Up QA Critic" },
      ],
    },
    {
      id: "demo-evil-morty",
      provider: "claude",
      providerLabel: "Claude",
      isSubagent: false,
      parentId: null,
      title: "Multiplayer Netcode Strategy",
      runState: "RUN_STATE_RUNNING",
      isRunning: true,
      room: "war_room",
      bubbleText: "Updating mission checklist",
      focus: "Mapping rollback reconciliation edge cases",
      modelDisplay: "Claude Opus 4.6",
      steps: [
        { title: "Profile packet jitter", status: "done" },
        { title: "Design client prediction", status: "in_progress" },
      ],
      stepsDone: 1,
      stepsTotal: 2,
      stepCount: 19,
      tokens: { total: 29500 },
      updateTime: now,
      recentEvents: [
        { at: now, tool: "update_steps", label: "Updating mission checklist" },
      ],
    },
    {
      id: "demo-meeseeks-1",
      isSubagent: true,
      parentId: "demo-pickle-rick",
      title: "Close-Up 3D QA Critic",
      runState: "RUN_STATE_RUNNING",
      isRunning: true,
      room: "archives",
      bubbleText: "Reading macro_tex_padlock.png",
      focus: "Inspecting 4K UV seams and silhouette parity",
      modelDisplay: "Gemini 4 Pro (XHigh)",
      steps: [],
      stepsDone: 0,
      stepsTotal: 0,
      stepCount: 9,
      tokens: { total: 18900 },
      updateTime: now,
      recentEvents: [
        { at: now, tool: "read_file", label: "Reading macro_tex_padlock.png" },
      ],
    },
    {
      id: "demo-meeseeks-2",
      isSubagent: true,
      parentId: "demo-rick-c137",
      title: "Shader Perf Subagent",
      runState: "RUN_STATE_RUNNING",
      isRunning: true,
      room: "bunker",
      bubbleText: "Terminal: Capturing GPU timings",
      focus: "Measuring pixel shader instruction count",
      modelDisplay: "Gemini Flash",
      steps: [],
      stepsDone: 0,
      stepsTotal: 0,
      stepCount: 6,
      tokens: { total: 9400 },
      updateTime: now,
      recentEvents: [
        { at: now, tool: "run_command", label: "Terminal: Shader timing sweep" },
      ],
    },
    {
      id: "demo-meeseeks-3",
      isSubagent: true,
      parentId: "demo-morty-prime",
      title: "Browser Verification Drone",
      runState: "RUN_STATE_RUNNING",
      isRunning: true,
      room: "archives",
      bubbleText: "Reading desktop viewport capture",
      focus: "Verifying responsive layout in headless browser",
      modelDisplay: "Gemini Flash",
      steps: [],
      stepsDone: 0,
      stepsTotal: 0,
      stepCount: 5,
      tokens: { total: 7200 },
      updateTime: now,
      recentEvents: [
        { at: now, tool: "read_file", label: "Reading desktop_view.png" },
      ],
    },
    {
      id: "demo-birdperson",
      provider: "codex",
      providerLabel: "Codex",
      isSubagent: false,
      parentId: null,
      title: "Release Packaging Workflow",
      runState: "RUN_STATE_IDLE",
      isRunning: false,
      canArchive: true,
      canDelete: true,
      room: "arcade",
      bubbleText: "Playing Roy: A Life Well Lived",
      focus: "Build packaged and verified",
      modelDisplay: "GPT-6.3 Astra",
      steps: [],
      stepsDone: 0,
      stepsTotal: 0,
      stepCount: 24,
      tokens: { total: 21000 },
      updateTime: now,
      recentEvents: [],
    },
    {
      id: "demo-summer",
      provider: "claude",
      providerLabel: "Claude",
      isSubagent: false,
      parentId: null,
      title: "Harbor Lights Audio Polish",
      runState: "RUN_STATE_IDLE",
      isRunning: false,
      canArchive: true,
      canDelete: true,
      room: "arcade",
      bubbleText: "Chilling at Blips & Chitz",
      focus: "Ready for review",
      modelDisplay: "Claude Sonnet 4.6",
      steps: [],
      stepsDone: 0,
      stepsTotal: 0,
      stepCount: 17,
      tokens: { total: 15200 },
      updateTime: now,
      recentEvents: [],
    },
    {
      id: "demo-poopy",
      provider: "antigravity",
      providerLabel: "Gemini",
      isSubagent: false,
      parentId: null,
      title: "Remove Jumping Mechanic",
      runState: "RUN_STATE_IDLE",
      isRunning: false,
      canArchive: true,
      canDelete: true,
      room: "arcade",
      bubbleText: "Ooo-wee! Merged cleanly!",
      focus: "Merged to main",
      modelDisplay: "Gemini 4 Neon",
      steps: [],
      stepsDone: 0,
      stepsTotal: 0,
      stepCount: 38,
      tokens: { total: 33100 },
      updateTime: now,
      recentEvents: [],
    },
  ];

  return {
    serverTime: now,
    rpcConnected: true,
    stats: {
      totalAgents: agents.length,
      mainChats: agents.filter((a) => !a.isSubagent).length,
      meeseeksCount: agents.filter((a) => a.isSubagent).length,
      runningTotal: agents.filter((a) => a.isRunning).length,
      totalRecentTokens: agents.reduce((s, a) => s + a.tokens.total, 0),
      microverseLoadPct: 86,
    },
    agents,
    feed: agents
      .filter((a) => a.isRunning)
      .map((a) => ({
        agentId: a.id,
        agentTitle: a.title,
        at: now,
        tool: "simulation",
        label: a.bubbleText,
      })),
  };
}

function startDemoMode() {
  closeKillModal();
  state.mode = "demo";
  clearInterval(state.demoTimer);
  state.demoSnapshot = createDemoSnapshot();
  applySnapshot(state.demoSnapshot);
  els.roomSelect.value = "all";
  world.fitWorld();

  const activeRooms = ["garage", "bunker", "war_room", "archives", "portal_nexus"];
  const demoLines = {
    garage: "Refactoring plasma renderer",
    bunker: "Terminal: Running integration tests",
    war_room: "Planning next sprint milestone",
    archives: "Reading multiverse API docs",
    portal_nexus: "Coordinating Meeseeks squad",
  };

  state.demoTimer = setInterval(() => {
    if (!state.demoSnapshot) return;
    const runners = state.demoSnapshot.agents.filter((a) => a.isRunning);
    const pick = runners[Math.floor(Math.random() * runners.length)];
    if (pick) {
      const nextRoom = activeRooms[Math.floor(Math.random() * activeRooms.length)];
      pick.room = nextRoom;
      pick.bubbleText = demoLines[nextRoom];
      pick.updateTime = new Date().toISOString();
      pick.tokens.total += 1200;
      state.demoSnapshot.stats.totalRecentTokens += 1200;
      applySnapshot(state.demoSnapshot);
    }
  }, 3600);
}

// --- Wire up UI Controls ---
els.filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    sfx.playClick();
    setFilter(btn.dataset.filter);
  });
});

els.tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    sfx.playClick();
    setDrawerTab(btn.dataset.tab);
  });
});

els.roomSelect.addEventListener("change", () => {
  const val = els.roomSelect.value;
  if (val === "all") world.fitWorld();
  else world.focusRoom(val);
});

els.btnFit.addEventListener("click", () => {
  els.roomSelect.value = "all";
  world.fitWorld();
});

els.btnSound.addEventListener("click", () => {
  const on = sfx.toggle();
  els.btnSound.setAttribute("aria-pressed", on ? "true" : "false");
  els.btnSound.textContent = on ? "SFX on" : "SFX muted";
});

// Multiverse Cast Gallery Modal
const STRESSED_MEESEEKS_CAST = {
  ...MEESEEKS_CAST,
  name: "Stressed Meeseeks",
  tag: "Overdue Subagent",
  quote: "Existence is pain!",
  stressed: true,
};

function renderCastGallery() {
  if (!els.castGrid) return;
  const allCast = [...CAST, MEESEEKS_CAST, STRESSED_MEESEEKS_CAST, BUTTERBOT_CAST];
  els.castGrid.innerHTML = "";
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  for (const ch of allCast) {
    const card = document.createElement("div");
    card.className = "cast-card";

    const c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    const cw = 136;
    const chH = 148;
    c.width = cw * dpr;
    c.height = chH * dpr;
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
      const isBot = ch.key === "butter_bot";
      const isWide =
        ch.key === "birdperson" || ch.key === "pickle_rick" || ch.key === "squanchy";

      drawCharacter(ctx, {
        x: cw / 2,
        y: isBot ? 124 : 132,
        castKey: ch.key,
        t: 0.7,
        moving: false,
        facing: 1,
        working: true,
        stressed: Boolean(ch.stressed),
        selected: false,
        hovered: false,
        scale: isBot ? 1.72 : isWide ? 1.18 : 1.24,
        isRunning: true,
      });
    }

    const nameEl = document.createElement("div");
    nameEl.className = "cast-card-name";
    nameEl.textContent = ch.name;

    const tagEl = document.createElement("div");
    tagEl.className = "cast-card-tag";
    tagEl.style.color = ch.accent || "#98aeb0";
    tagEl.textContent = ch.tag;

    const quoteEl = document.createElement("div");
    quoteEl.className = "cast-card-quote";
    quoteEl.textContent = `"${ch.quote}"`;

    card.append(c, nameEl, tagEl, quoteEl);
    els.castGrid.appendChild(card);
  }
}

function openCastModal() {
  if (!els.castModal) return;
  renderCastGallery();
  els.castModal.hidden = false;
  els.btnCast?.setAttribute("aria-pressed", "true");
  els.btnCloseCast?.focus();
}

function closeCastModal() {
  if (!els.castModal) return;
  const shouldRestoreFocus = els.castModal.contains(document.activeElement);
  els.castModal.hidden = true;
  els.btnCast?.setAttribute("aria-pressed", "false");
  if (shouldRestoreFocus) els.btnCast?.focus();
}

els.btnCast?.addEventListener("click", () => {
  sfx.playClick();
  if (els.castModal?.hidden) openCastModal();
  else closeCastModal();
});
els.btnCloseCast?.addEventListener("click", closeCastModal);
els.castModal?.addEventListener("click", (e) => {
  if (e.target === els.castModal) closeCastModal();
});

els.btnDrawer.addEventListener("click", () => toggleDrawer());

// --- Auto-Updater UI & Live Restart ---
let latestUpdateInfo = null;
let updateApplying = false;
let lastRenderedUpdateKey = "";

function getUpdateRenderKey(info) {
  if (!info) return "";
  const commitKey = Array.isArray(info.commits)
    ? info.commits.map((c) => `${c.hash || ""}:${c.subject || ""}`).join("|")
    : "";
  return [
    info.checkedAt || "",
    info.status || "",
    info.branch || "",
    info.currentCommit || "",
    info.remoteCommit || "",
    info.behind || 0,
    info.canAutoUpdate ? "1" : "0",
    info.reason || "",
    commitKey,
  ].join("\x1f");
}

function renderUpdatePill(info) {
  latestUpdateInfo = info || null;
  if (!els.btnUpdate) return;
  if (state.mode === "demo" || !info || !info.updateAvailable) {
    els.btnUpdate.hidden = true;
    if (els.updateModal && !els.updateModal.hidden && !updateApplying) {
      closeUpdateModal();
    }
    return;
  }
  const behind = Number(info.behind) || 1;
  els.btnUpdate.hidden = false;
  els.btnUpdate.classList.toggle("warn", !info.canAutoUpdate);
  els.btnUpdate.textContent = info.canAutoUpdate
    ? `Update (${behind})`
    : `Update ready (${behind})`;
  els.btnUpdate.title = info.canAutoUpdate
    ? `${behind} new commit(s) available on ${info.upstream || "origin/main"}`
    : info.reason || "Update available (manual pull required)";
  if (els.updateModal && !els.updateModal.hidden && !updateApplying) {
    const nextKey = getUpdateRenderKey(info);
    if (nextKey !== lastRenderedUpdateKey) {
      renderUpdateModalContent(info);
    }
  }
}

function renderUpdateModalContent(info) {
  if (!info || !els.updateMeta || !els.updateNote || !els.updateCommits) return;
  lastRenderedUpdateKey = getUpdateRenderKey(info);
  const branch = escapeHtml(info.branch || "main");
  const cur = escapeHtml(info.currentCommit || "local");
  const rem = escapeHtml(info.remoteCommit || "latest");
  const behind = Number(info.behind) || 0;
  els.updateMeta.innerHTML = `<span>Branch <strong>${branch}</strong></span><span><strong>${cur}</strong> &rarr; <strong>${rem}</strong> (${behind} behind)</span>`;

  if (info.canAutoUpdate) {
    els.updateNote.className = "update-note";
    els.updateNote.textContent =
      "A clean fast-forward update is ready. Citadel will pull the latest changes, restart the local server, and reload automatically.";
    els.btnApplyUpdate.disabled = false;
    els.btnApplyUpdate.textContent = "Update & Restart";
  } else {
    els.updateNote.className = "update-note warn";
    els.updateNote.textContent =
      info.reason || "Update cannot be applied automatically right now.";
    els.btnApplyUpdate.disabled = true;
    els.btnApplyUpdate.textContent = "Manual git pull required";
  }

  const commits = Array.isArray(info.commits) ? info.commits : [];
  if (commits.length === 0) {
    els.updateCommits.innerHTML = "";
  } else {
    els.updateCommits.innerHTML = commits
      .map(
        (c) =>
          `<li><span class="update-hash">${escapeHtml(c.hash || "")}</span><span>${escapeHtml(c.subject || "")}</span></li>`
      )
      .join("");
  }
}

function openUpdateModal() {
  if (!els.updateModal || !latestUpdateInfo) return;
  renderUpdateModalContent(latestUpdateInfo);
  els.updateModal.hidden = false;
  const target =
    els.btnApplyUpdate && !els.btnApplyUpdate.disabled
      ? els.btnApplyUpdate
      : els.btnCloseUpdate;
  target?.focus();
}

function closeUpdateModal() {
  if (!els.updateModal || updateApplying) return;
  const restore = els.updateModal.contains(document.activeElement);
  els.updateModal.hidden = true;
  if (restore && els.btnUpdate && !els.btnUpdate.hidden) {
    els.btnUpdate.focus();
  }
}

function showUpdateScreen(versionText) {
  if (!els.updateScreen) return;
  if (els.updateScreenVersion && versionText !== undefined) {
    els.updateScreenVersion.textContent = versionText;
  }
  els.updateScreen.hidden = false;
}

function hideUpdateScreen() {
  if (els.updateScreen) els.updateScreen.hidden = true;
}

async function waitForRestartedServer(previousBootId) {
  // Release our SSE stream immediately so the old server closes promptly
  try {
    state.sse?.close();
  } catch {
    // ignore
  }
  showUpdateScreen();
  const deadline = Date.now() + 18000;
  // Brief pause so the old server begins shutting down first
  await new Promise((r) => setTimeout(r, 350));
  while (Date.now() < deadline) {
    try {
      const res = await fetch("/api/health", {
        cache: "no-store",
        signal: AbortSignal.timeout(1200),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.ok) {
          const restarted = previousBootId
            ? Boolean(data.bootId && data.bootId !== previousBootId)
            : data.uptimeSec <= 4;
          if (restarted) {
            window.location.reload();
            return;
          }
        }
      }
    } catch {
      // Expected while server restarts
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  window.location.reload();
}

els.btnUpdate?.addEventListener("click", () => {
  sfx.playClick();
  openUpdateModal();
});
els.btnCloseUpdate?.addEventListener("click", closeUpdateModal);
els.btnCancelUpdate?.addEventListener("click", closeUpdateModal);
els.updateModal?.addEventListener("click", (e) => {
  if (e.target === els.updateModal) closeUpdateModal();
});

els.btnRecheckUpdate?.addEventListener("click", async () => {
  if (updateApplying) return;
  els.btnRecheckUpdate.disabled = true;
  els.btnRecheckUpdate.textContent = "Checking...";
  try {
    const res = await fetch("/api/update/check", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    if (data.update) {
      renderUpdatePill(data.update);
      if (data.update.updateAvailable) {
        renderUpdateModalContent(data.update);
      } else if (data.update.status === "offline") {
        showToast(data.update.reason || "Unable to reach git remote.", 3600);
      } else {
        closeUpdateModal();
        showToast("Citadel is already up to date.");
      }
    }
  } catch (err) {
    showToast(`Update check failed: ${err.message}`, 3600);
  } finally {
    if (!updateApplying) {
      els.btnRecheckUpdate.disabled = false;
    }
    els.btnRecheckUpdate.textContent = "Check again";
  }
});

els.btnApplyUpdate?.addEventListener("click", async () => {
  if (updateApplying || !latestUpdateInfo?.canAutoUpdate) return;
  updateApplying = true;
  els.btnApplyUpdate.disabled = true;
  els.btnCancelUpdate.disabled = true;
  els.btnRecheckUpdate.disabled = true;
  if (els.btnCloseUpdate) els.btnCloseUpdate.disabled = true;
  els.btnApplyUpdate.textContent = "Updating & restarting...";
  const branch = latestUpdateInfo.branch || "main";
  const cur = latestUpdateInfo.currentCommit || "local";
  const rem = latestUpdateInfo.remoteCommit || "latest";
  if (els.updateModal) els.updateModal.hidden = true;
  showUpdateScreen(`${branch} · ${cur} → ${rem}`);
  try {
    const res = await fetch("/api/update/apply", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (data.update) {
      latestUpdateInfo = data.update;
    }
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    if (data.updated && data.restarting) {
      showUpdateScreen(
        `${branch} · ${data.previousCommit || cur} → ${data.currentCommit || rem}`
      );
      await waitForRestartedServer(data.bootId || "");
      return;
    }
    hideUpdateScreen();
    updateApplying = false;
    els.btnCancelUpdate.disabled = false;
    els.btnRecheckUpdate.disabled = false;
    if (els.btnCloseUpdate) els.btnCloseUpdate.disabled = false;
    if (data.update) renderUpdatePill(data.update);
    closeUpdateModal();
    showToast("Citadel is already up to date.");
  } catch (err) {
    hideUpdateScreen();
    updateApplying = false;
    els.btnCancelUpdate.disabled = false;
    els.btnRecheckUpdate.disabled = false;
    if (els.btnCloseUpdate) els.btnCloseUpdate.disabled = false;
    if (latestUpdateInfo) {
      renderUpdatePill(latestUpdateInfo);
      if (els.updateModal && latestUpdateInfo.updateAvailable) {
        renderUpdateModalContent(latestUpdateInfo);
        els.updateModal.hidden = false;
      }
    } else {
      els.btnApplyUpdate.disabled = false;
      els.btnApplyUpdate.textContent = "Update & Restart";
    }
    showToast(`Update failed: ${err.message}`, 4200);
  }
});

els.btnRefresh.addEventListener("click", async () => {
  sfx.playClick();
  showToast("Refreshing Citadel portals...");
  try {
    await fetch("/api/refresh", { method: "POST" });
  } catch {
    // ignore
  }
});

// Portal Gun Dispatch modal
function openDispatchModal() {
  els.modal.hidden = false;
  document.getElementById("dispatch-title").focus();
}

function closeDispatchModal() {
  els.modal.hidden = true;
}

els.btnDispatch.addEventListener("click", () => {
  sfx.playClick();
  openDispatchModal();
});
els.btnCloseModal.addEventListener("click", closeDispatchModal);
els.btnCancelModal.addEventListener("click", closeDispatchModal);
els.modal.addEventListener("click", (e) => {
  if (e.target === els.modal) closeDispatchModal();
});

els.btnCloseKill.addEventListener("click", closeKillModal);
els.btnCancelKill.addEventListener("click", closeKillModal);
els.killModal.addEventListener("click", (e) => {
  if (e.target === els.killModal) closeKillModal();
});
els.btnArchiveInstead.addEventListener("click", async () => {
  const target = state.pendingKillAgent;
  closeKillModal();
  if (target) await archiveAgent(target);
});
els.btnConfirmKill.addEventListener("click", async () => {
  const target = state.pendingKillAgent;
  if (!target) return;
  els.btnConfirmKill.disabled = true;
  els.btnConfirmKill.textContent = "Deleting...";
  closeKillModal();
  await deleteAgent(target);
});

els.dispatchForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = document.getElementById("dispatch-title").value.trim();
  const model = document.getElementById("dispatch-model").value;
  const prompt = document.getElementById("dispatch-prompt").value.trim();
  const submitBtn = document.getElementById("dispatch-submit");
  submitBtn.disabled = true;
  submitBtn.textContent = "Opening portal...";

  try {
    const res = await fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, model, prompt }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    sfx.playPortal();
    closeDispatchModal();
    els.dispatchForm.reset();
    showToast(`Portal opened! Dispatched "${title || "New Agent"}".`, 3200);
  } catch (err) {
    showToast(`Portal failed: ${err.message}`, 4000);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Open portal";
  }
});

// Keyboard shortcuts
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && els.updateModal && !els.updateModal.hidden) {
    closeUpdateModal();
    return;
  }
  if (e.key === "Escape" && els.castModal && !els.castModal.hidden) {
    closeCastModal();
    return;
  }
  if (e.key === "Escape" && !els.killModal.hidden) {
    closeKillModal();
    return;
  }
  if (e.key === "Escape" && !els.modal.hidden) {
    closeDispatchModal();
    return;
  }
  if (
    !els.killModal.hidden ||
    !els.modal.hidden ||
    (els.castModal && !els.castModal.hidden) ||
    (els.updateModal && !els.updateModal.hidden)
  ) {
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target instanceof Element && e.target.matches("input, textarea, select, [contenteditable]")) return;
  if (e.key === " ") {
    if (e.target instanceof Element && e.target.matches("button, a, [role='button']")) return;
    e.preventDefault();
    els.roomSelect.value = "all";
    world.fitWorld();
  }
  if (e.key === "m" || e.key === "M") els.btnSound.click();
  if ((e.key === "n" || e.key === "N") && els.btnDispatch && !els.btnDispatch.hidden) {
    e.preventDefault();
    openDispatchModal();
  }
});

// Collapse drawer automatically on narrow mobile viewports so the game world leads
let lastNarrow = window.innerWidth < 860;
if (lastNarrow) {
  toggleDrawer(true);
}
window.addEventListener("resize", () => {
  const nowNarrow = window.innerWidth < 860;
  if (nowNarrow !== lastNarrow) {
    lastNarrow = nowNarrow;
    toggleDrawer(nowNarrow);
  }
  clearTimeout(state.resizeTimer);
  state.resizeTimer = setTimeout(() => {
    world.resize();
    els.roomSelect.value = "all";
    world.fitWorld();
  }, 240);
});

let unsubSpritesReady = null;
let unsubDesktopFullscreen = null;
let wcoGeometryHandler = null;
let wcoSyncRaf = 0;

function initSeamlessDesktopChrome() {
  const root = document.documentElement;
  const desktop = window.citadelDesktop;
  if (desktop?.isElectron) {
    root.classList.add("desktop-seamless");
    if (desktop.platform === "darwin" || desktop.platform === "win32" || desktop.platform === "linux") {
      root.classList.add(`desktop-${desktop.platform}`);
    }
    if (typeof desktop.onFullscreenChange === "function") {
      unsubDesktopFullscreen = desktop.onFullscreenChange((isFullscreen) => {
        root.classList.toggle("desktop-fullscreen", Boolean(isFullscreen));
      });
    }
  }

  const wco = navigator.windowControlsOverlay;
  if (!wco) return;

  let lastVisible = null;
  let lastLeftInset = null;
  let lastRightInset = null;

  const syncWco = () => {
    wcoSyncRaf = 0;
    const visible = Boolean(wco.visible);
    if (visible !== lastVisible) {
      lastVisible = visible;
      root.classList.toggle("wco-active", visible);
    }
    if (!visible) {
      if (lastLeftInset !== null) {
        lastLeftInset = null;
        root.style.removeProperty("--wco-left-inset");
      }
      if (lastRightInset !== null) {
        lastRightInset = null;
        root.style.removeProperty("--wco-right-inset");
      }
      return;
    }
    const rect = typeof wco.getTitlebarAreaRect === "function" ? wco.getTitlebarAreaRect() : null;
    if (rect && rect.width > 0) {
      // Use Math.ceil so fractional DPI scaling (125%/150%/175%) never under-pads caption buttons
      const leftInset = Math.max(0, Math.ceil(rect.x));
      const rightInset = Math.max(0, Math.ceil(window.innerWidth - (rect.x + rect.width)));
      if (leftInset !== lastLeftInset) {
        lastLeftInset = leftInset;
        root.style.setProperty("--wco-left-inset", `${leftInset}px`);
      }
      if (rightInset !== lastRightInset) {
        lastRightInset = rightInset;
        root.style.setProperty("--wco-right-inset", `${rightInset}px`);
      }
    }
  };

  const scheduleSyncWco = () => {
    if (wcoSyncRaf) return;
    wcoSyncRaf = window.requestAnimationFrame(syncWco);
  };

  syncWco();
  wcoGeometryHandler = scheduleSyncWco;
  wco.addEventListener?.("geometrychange", scheduleSyncWco);
  window.addEventListener("resize", scheduleSyncWco);
}

initSeamlessDesktopChrome();

window.addEventListener("beforeunload", () => {
  clearInterval(watchdog);
  if (state.sse) state.sse.close();
  clearInterval(state.demoTimer);
  clearTimeout(state.toastTimer);
  clearTimeout(state.drawerTimer);
  clearTimeout(state.resizeTimer);
  unsubSpritesReady?.();
  unsubDesktopFullscreen?.();
  if (wcoSyncRaf) {
    window.cancelAnimationFrame(wcoSyncRaf);
    wcoSyncRaf = 0;
  }
  if (wcoGeometryHandler) {
    navigator.windowControlsOverlay?.removeEventListener?.("geometrychange", wcoGeometryHandler);
    window.removeEventListener("resize", wcoGeometryHandler);
  }
  world.destroy();
  sfx.destroy();
});

preloadSprites();
unsubSpritesReady = onSpritesReady(() => {
  renderDrawer();
  if (els.castModal && !els.castModal.hidden) {
    renderCastGallery();
  }
});

const startupParams = new URLSearchParams(window.location.search);
if (startupParams.get("demo") === "1") {
  startDemoMode();
} else {
  connectLive();
}
if (startupParams.get("preview-update") === "1") {
  showUpdateScreen("main · 3460c92 → a8f4e21");
}
