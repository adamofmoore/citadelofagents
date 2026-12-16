// Used on the server and while a previously started Citadel finishes its session.
export function withCodex(base, sample, now = Date.now()) {
  if (base.codex) return base;
  const connected = Boolean(sample?.connected && Math.abs(now - sample.sampledAt) < 10_000);
  const workers = connected ? sample.agents : [];
  const codex = { connected, sampledAt: sample?.sampledAt || null };
  if (!workers.length) return { ...base, codex };

  const links = new Map();
  const feed = [...base.feed];
  for (const worker of workers) {
    if (worker.parentId) {
      if (!links.has(worker.parentId)) links.set(worker.parentId, []);
      links.get(worker.parentId).push(worker.id);
    }
    for (const event of worker.recentEvents) {
      feed.push({ ...event, agentId: worker.id, agentTitle: worker.title, isSubagent: worker.isSubagent });
    }
  }
  const agents = [...base.agents, ...workers.map(a => ({
    ...a, subagentIds: links.get(a.id) || [],
  }))].sort((a, b) =>
    Number(b.isRunning) - Number(a.isRunning) ||
    Number(a.isSubagent) - Number(b.isSubagent) ||
    Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
    b.updateMs - a.updateMs);
  const mainChats = agents.filter(a => !a.isSubagent).length;
  const runningMain = agents.filter(a => a.isRunning && !a.isSubagent).length;
  const runningMeeseeks = agents.filter(a => a.isRunning && a.isSubagent).length;
  const runningTotal = runningMain + runningMeeseeks;
  return {
    ...base, codex, agents,
    feed: feed.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 40),
    stats: {
      ...base.stats, totalAgents: agents.length, mainChats, meeseeksCount: agents.length - mainChats,
      runningMain, runningMeeseeks, runningTotal,
      microverseLoadPct: Math.min(100, runningTotal * 18 + (runningMain ? 12 : 4)),
    },
  };
}
