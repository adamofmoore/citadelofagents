/**
 * Citadel of Agents — 2.5D Top-Down Interactive Game World Renderer & Simulation.
 */

import {
  assignCharacter,
  drawCharacter,
  drawMeeseeksBox,
  drawPlumbus,
  drawPortal,
  drawSpaceCruiser,
} from "./sprites.js";

export const WORLD_W = 1680;
export const WORLD_H = 1060;

export const ROOMS = {
  garage: {
    id: "garage",
    name: "Rick's Garage Lab",
    subtitle: "Coding & file edits",
    x: 40,
    y: 40,
    w: 500,
    h: 430,
    floor: "#111b27",
    tile: "#162333",
    border: "#39d353",
    accent: "#78f542",
    door: { x: 290, y: 470 },
    spots: [
      { x: 140, y: 205 },
      { x: 265, y: 205 },
      { x: 390, y: 205 },
      { x: 165, y: 340 },
      { x: 395, y: 345 },
      { x: 465, y: 265 },
    ],
  },
  war_room: {
    id: "war_room",
    name: "Citadel War Room",
    subtitle: "Planning & strategy",
    x: 580,
    y: 40,
    w: 500,
    h: 430,
    floor: "#121a28",
    tile: "#182235",
    border: "#f7d154",
    accent: "#f7d154",
    door: { x: 830, y: 470 },
    spots: [
      { x: 740, y: 215 },
      { x: 920, y: 215 },
      { x: 730, y: 325 },
      { x: 930, y: 325 },
      { x: 830, y: 165 },
      { x: 830, y: 365 },
    ],
  },
  archives: {
    id: "archives",
    name: "Microverse Archives",
    subtitle: "Research & reading",
    x: 1120,
    y: 40,
    w: 520,
    h: 430,
    floor: "#101b29",
    tile: "#152538",
    border: "#38d9f5",
    accent: "#38d9f5",
    door: { x: 1380, y: 470 },
    spots: [
      { x: 1225, y: 210 },
      { x: 1365, y: 210 },
      { x: 1505, y: 210 },
      { x: 1245, y: 345 },
      { x: 1395, y: 345 },
      { x: 1525, y: 345 },
    ],
  },
  bunker: {
    id: "bunker",
    name: "Terminal Bunker",
    subtitle: "Commands, builds & tests",
    x: 40,
    y: 505,
    w: 500,
    h: 515,
    floor: "#0f1923",
    tile: "#142230",
    border: "#4ade80",
    accent: "#4ade80",
    door: { x: 290, y: 505 },
    spots: [
      { x: 145, y: 655 },
      { x: 285, y: 655 },
      { x: 420, y: 655 },
      { x: 145, y: 805 },
      { x: 285, y: 805 },
      { x: 420, y: 805 },
      { x: 215, y: 925 },
      { x: 360, y: 925 },
    ],
  },
  portal_nexus: {
    id: "portal_nexus",
    name: "Portal Nexus",
    subtitle: "Subagents & Meeseeks box",
    x: 580,
    y: 505,
    w: 500,
    h: 515,
    floor: "#0e1a21",
    tile: "#13262f",
    border: "#78f542",
    accent: "#78f542",
    door: { x: 830, y: 505 },
    spots: [
      { x: 705, y: 675 },
      { x: 955, y: 675 },
      { x: 705, y: 845 },
      { x: 955, y: 845 },
      { x: 830, y: 915 },
      { x: 655, y: 760 },
      { x: 1005, y: 760 },
    ],
  },
  arcade: {
    id: "arcade",
    name: "Blips & Chitz Lounge",
    subtitle: "Idle & completed chats",
    x: 1120,
    y: 505,
    w: 520,
    h: 365,
    floor: "#171429",
    tile: "#1f1b38",
    border: "#c084fc",
    accent: "#e879f9",
    door: { x: 1380, y: 505 },
    spots: [
      { x: 1195, y: 675 },
      { x: 1320, y: 675 },
      { x: 1445, y: 675 },
      { x: 1565, y: 675 },
      { x: 1245, y: 765 },
      { x: 1380, y: 765 },
      { x: 1515, y: 765 },
      { x: 1195, y: 840 },
      { x: 1335, y: 840 },
      { x: 1475, y: 840 },
      { x: 1585, y: 840 },
    ],
  },
  quarantine: {
    id: "quarantine",
    name: "Anatomy Park Quarantine",
    subtitle: "Errors & cancelling runs",
    x: 1120,
    y: 895,
    w: 520,
    h: 125,
    floor: "#23121a",
    tile: "#2e1621",
    border: "#ff4f6d",
    accent: "#ff4f6d",
    door: { x: 1120, y: 955 },
    spots: [
      { x: 1230, y: 975 },
      { x: 1350, y: 975 },
      { x: 1470, y: 975 },
      { x: 1575, y: 975 },
    ],
  },
};

const CONCOURSE_Y = 488;
const MEESEEKS_BOX_POS = { x: 830, y: 600 };
const CRUISER_POS = { x: 270, y: 345 };
const PLUMBUS_POS = { x: 485, y: 125 };
const MAX_PORTALS = 24;
const MAX_PARTICLES = 240;

export class CitadelWorld {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.callbacks = callbacks;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = 1200;
    this.viewH = 800;

    // Camera state (world coords at center + zoom)
    this.cam = {
      x: WORLD_W / 2,
      y: WORLD_H / 2,
      zoom: 0.72,
      targetX: WORLD_W / 2,
      targetY: WORLD_H / 2,
      targetZoom: 0.72,
    };
    this.followAgentId = null;

    // Interaction state
    this.dragging = false;
    this.dragMoved = false;
    this.lastPointer = { x: 0, y: 0 };
    this.hoveredAgentId = null;
    this.selectedAgentId = null;
    this.filterMode = "all"; // 'all' | 'running' | 'meeseeks'
    this.providerFilter = "all"; // 'all' | 'antigravity' | 'codex' | 'claude'

    // Entities & VFX
    this.entities = new Map(); // id -> animated entity
    this.portals = []; // temporary spawn/warp portals
    this.particles = [];
    this.stars = Array.from({ length: 85 }, (_, i) => ({
      x: ((i * 397) % (WORLD_W + 400)) - 200,
      y: ((i * 251) % (WORLD_H + 300)) - 150,
      r: (i % 3) * 0.65 + 0.7,
      phase: i * 0.7,
    }));

    this.stats = { runningTotal: 0, microverseLoadPct: 10, meeseeksCount: 0, totalRecentTokens: 0 };
    this.cruiserBoostUntil = 0;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.lastFrame = performance.now();
    this.t = 0;
    this.rafId = null;

    this._bindEvents();
    this.resize();
    this.fitWorld(true);
    this._startLoop();
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener("resize", this._onResize);

    this._onPointerDown = (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    this._onPointerMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (this.dragging) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        if (Math.hypot(dx, dy) > 3) {
          this.dragMoved = true;
          this.followAgentId = null;
        }
        this.cam.targetX -= dx / this.cam.zoom;
        this.cam.targetY -= dy / this.cam.zoom;
        this.cam.x = this.cam.targetX;
        this.cam.y = this.cam.targetY;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        return;
      }

      const worldPt = this.screenToWorld(sx, sy);
      const hit = this._hitTestAgent(worldPt.x, worldPt.y);
      this.hoveredAgentId = hit ? hit.id : null;

      const overProp =
        Math.hypot(worldPt.x - MEESEEKS_BOX_POS.x, worldPt.y - MEESEEKS_BOX_POS.y) < 28 ||
        Math.hypot(worldPt.x - CRUISER_POS.x, worldPt.y - CRUISER_POS.y) < 52;
      this.canvas.style.cursor = hit || overProp ? "pointer" : "grab";
    };

    this._onPointerUp = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (!this.dragMoved) {
        const rect = this.canvas.getBoundingClientRect();
        const worldPt = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        this._handleClick(worldPt.x, worldPt.y);
      }
    };

    this._onPointerCancel = (e) => {
      this.dragging = false;
      this.dragMoved = false;
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    this._onWheel = (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.9 : 1.11;
      this.cam.targetZoom = Math.max(0.38, Math.min(2.1, this.cam.targetZoom * factor));
    };

    this.canvas.addEventListener("pointerdown", this._onPointerDown);
    this.canvas.addEventListener("pointermove", this._onPointerMove);
    this.canvas.addEventListener("pointerup", this._onPointerUp);
    this.canvas.addEventListener("pointercancel", this._onPointerCancel);
    this.canvas.addEventListener("wheel", this._onWheel, { passive: false });
  }

  resize() {
    if (!this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.viewW = Math.max(320, rect.width);
    this.viewH = Math.max(300, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
  }

  fitWorld(instant = false) {
    this.followAgentId = null;
    const pad = 42;
    const zx = (this.viewW - pad * 2) / WORLD_W;
    const zy = (this.viewH - pad * 2) / WORLD_H;
    const z = Math.max(0.35, Math.min(1.15, Math.min(zx, zy)));
    this.cam.targetX = WORLD_W / 2;
    this.cam.targetY = WORLD_H / 2;
    this.cam.targetZoom = z;
    if (instant) {
      this.cam.x = this.cam.targetX;
      this.cam.y = this.cam.targetY;
      this.cam.zoom = this.cam.targetZoom;
    }
  }

  focusRoom(roomId) {
    const r = ROOMS[roomId];
    if (!r) return;
    this.followAgentId = null;
    this.cam.targetX = r.x + r.w / 2;
    this.cam.targetY = r.y + r.h / 2;
    this.cam.targetZoom = Math.min(1.4, Math.min((this.viewW - 80) / r.w, (this.viewH - 80) / r.h));
  }

  focusAgent(agentId, follow = true) {
    const ent = this.entities.get(agentId);
    if (!ent) return;
    this.selectedAgentId = agentId;
    if (follow) this.followAgentId = agentId;
    this.cam.targetX = ent.x;
    this.cam.targetY = ent.y - 20;
    this.cam.targetZoom = Math.max(this.cam.targetZoom, 1.15);
  }

  setSelectedAgent(agentId) {
    this.selectedAgentId = agentId;
  }

  setFilter(mode) {
    this.filterMode = mode;
  }

  setProviderFilter(provider) {
    this.providerFilter = provider || "all";
  }

  vanishAgent(agentId, color = "#ff4f6d") {
    const ent = this.entities.get(agentId);
    if (!ent) return;
    this.spawnBurst(ent.x, ent.y - 22, color, 24);
    this.spawnPortal(ent.x, ent.y, 32);
    if (this.followAgentId === agentId) this.followAgentId = null;
    if (this.hoveredAgentId === agentId) this.hoveredAgentId = null;
    if (this.selectedAgentId === agentId) this.selectedAgentId = null;
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.viewW / 2) / this.cam.zoom + this.cam.x,
      y: (sy - this.viewH / 2) / this.cam.zoom + this.cam.y,
    };
  }

  _hitTestAgent(wx, wy) {
    // Check front-to-back (higher y first)
    const list = Array.from(this.entities.values())
      .filter((e) => this._isVisible(e))
      .sort((a, b) => b.y - a.y);
    for (const ent of list) {
      const dx = wx - ent.x;
      const dy = wy - (ent.y - 26);
      if (Math.abs(dx) <= 22 && Math.abs(dy) <= 32) {
        return ent;
      }
    }
    return null;
  }

  _handleClick(wx, wy) {
    const hit = this._hitTestAgent(wx, wy);
    if (hit) {
      this.selectedAgentId = hit.id;
      if (this.callbacks.onSelectAgent) this.callbacks.onSelectAgent(hit.data);
      return;
    }

    // Check Meeseeks Box prop!
    if (Math.hypot(wx - MEESEEKS_BOX_POS.x, wy - MEESEEKS_BOX_POS.y) < 28) {
      this.spawnBurst(MEESEEKS_BOX_POS.x, MEESEEKS_BOX_POS.y - 10, "#38d9f5", 22);
      if (this.callbacks.onMeeseeksBoxClick) this.callbacks.onMeeseeksBoxClick();
      return;
    }

    // Check Rick's Space Cruiser!
    if (Math.hypot(wx - CRUISER_POS.x, wy - CRUISER_POS.y) < 54) {
      this.cruiserBoostUntil = this.t + 2.5;
      this.spawnBurst(CRUISER_POS.x - 45, CRUISER_POS.y, "#78f542", 20);
      if (this.callbacks.onCruiserClick) this.callbacks.onCruiserClick();
      return;
    }

    // Check room header clicks to smoothly zoom to room
    for (const r of Object.values(ROOMS)) {
      if (wx >= r.x + 12 && wx <= r.x + 260 && wy >= r.y + 8 && wy <= r.y + 44) {
        this.focusRoom(r.id);
        return;
      }
    }

    // Deselect on empty click
    this.selectedAgentId = null;
    this.followAgentId = null;
    if (this.callbacks.onSelectAgent) this.callbacks.onSelectAgent(null);
  }

  spawnPortal(x, y, maxRadius = 38) {
    if (document.hidden) return;
    if (this.portals.length >= MAX_PORTALS) {
      this.portals.shift();
    }
    this.portals.push({
      x,
      y,
      age: 0,
      duration: 2.1,
      maxRadius,
    });
    this.spawnBurst(x, y, "#78f542", 16);
  }

  spawnBurst(x, y, color, count = 14) {
    if (this.reducedMotion || document.hidden) return;
    const room = Math.max(0, MAX_PARTICLES - this.particles.length);
    const toSpawn = Math.min(count, room);
    for (let i = 0; i < toSpawn; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 85;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        life: 0.45 + Math.random() * 0.55,
        maxLife: 1.0,
        r: 2 + Math.random() * 3,
        color,
      });
    }
  }

  syncSnapshot(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.agents)) return;
    this.stats = snapshot.stats || this.stats;

    // Group agents by room so each gets a clean non-overlapping workstation spot
    const roomCounters = new Map();
    const activeIds = new Set();

    for (const agent of snapshot.agents) {
      activeIds.add(agent.id);
      const roomId = ROOMS[agent.room] ? agent.room : "arcade";
      const room = ROOMS[roomId];
      const idx = roomCounters.get(roomId) || 0;
      roomCounters.set(roomId, idx + 1);

      const spot = room.spots[idx % room.spots.length];
      // Slight deterministic offset if room overflows its primary spots
      const ring = Math.floor(idx / room.spots.length);
      const targetX = spot.x + (ring > 0 ? ((idx % 2 === 0 ? 1 : -1) * 26 * ring) : 0);
      const targetY = spot.y + (ring > 0 ? 22 * ring : 0);

      let ent = this.entities.get(agent.id);
      if (!ent) {
        const cast = assignCharacter(agent);
        ent = {
          id: agent.id,
          cast,
          data: agent,
          roomId,
          x: targetX,
          y: targetY,
          waypoints: [],
          facing: idx % 2 === 0 ? 1 : -1,
          speed: agent.isSubagent ? 155 : 120,
          moving: false,
          spawnedAt: this.t,
        };
        this.entities.set(agent.id, ent);

        // Open a portal for newly arriving active agents!
        if (agent.isRunning) {
          this.spawnPortal(targetX, targetY, agent.isSubagent ? 28 : 40);
          if (agent.isSubagent) {
            this.spawnBurst(targetX, targetY - 22, "#38d9f5", 18);
            if (this.callbacks.onAgentSpawned) this.callbacks.onAgentSpawned(agent, true);
          } else if (this.callbacks.onAgentSpawned) {
            this.callbacks.onAgentSpawned(agent, false);
          }
        }
      } else {
        const prevRoom = ent.roomId;
        const wasRunning = ent.data.isRunning;
        ent.data = agent;

        if (prevRoom !== roomId) {
          ent.roomId = roomId;
          // If waking up from idle, portal directly into the target room!
          if (!wasRunning && agent.isRunning) {
            this.spawnPortal(ent.x, ent.y, 34);
            ent.x = targetX;
            ent.y = targetY;
            ent.waypoints = [];
            this.spawnPortal(targetX, targetY, 38);
            if (this.callbacks.onPortalJump) this.callbacks.onPortalJump(agent);
          } else {
            // Walk naturally through doorways & central concourse!
            const oldDoor = ROOMS[prevRoom]?.door;
            const newDoor = room.door;
            const path = [];
            if (oldDoor) path.push({ x: oldDoor.x, y: oldDoor.y });
            path.push({ x: oldDoor ? oldDoor.x : ent.x, y: CONCOURSE_Y });
            path.push({ x: newDoor.x, y: CONCOURSE_Y });
            path.push({ x: newDoor.x, y: newDoor.y });
            path.push({ x: targetX, y: targetY });
            ent.waypoints = path;
          }
        } else if (
          ent.waypoints.length === 0 &&
          Math.hypot(targetX - ent.x, targetY - ent.y) > 28
        ) {
          ent.waypoints = [{ x: targetX, y: targetY }];
        }
      }
    }

    // Remove departed agents with a cyan puff if Meeseeks
    for (const [id, ent] of this.entities.entries()) {
      if (!activeIds.has(id)) {
        if (ent.data.isSubagent) {
          this.spawnBurst(ent.x, ent.y - 20, "#38d9f5", 18);
        }
        if (this.followAgentId === id) this.followAgentId = null;
        if (this.hoveredAgentId === id) this.hoveredAgentId = null;
        if (this.selectedAgentId === id) this.selectedAgentId = null;
        this.entities.delete(id);
      }
    }
  }

  _isVisible(ent) {
    if (this.providerFilter !== "all") {
      const prov = ent.data.provider || ent.data.source || "antigravity";
      if (prov !== this.providerFilter) return false;
    }
    if (this.filterMode === "running") return ent.data.isRunning;
    if (this.filterMode === "meeseeks") return ent.data.isSubagent;
    return true;
  }

  _startLoop() {
    const tick = (now) => {
      const dt = Math.max(0, Math.min(0.05, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.t += this.reducedMotion ? dt * 0.2 : dt;
      this._update(dt);
      this._render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _update(dt) {
    // Follow selected agent smoothly
    if (this.followAgentId) {
      const ent = this.entities.get(this.followAgentId);
      if (ent) {
        this.cam.targetX = ent.x;
        this.cam.targetY = ent.y - 20;
      }
    }

    // Smooth camera lerp
    const lerp = Math.min(1, dt * 8);
    this.cam.x += (this.cam.targetX - this.cam.x) * lerp;
    this.cam.y += (this.cam.targetY - this.cam.y) * lerp;
    this.cam.zoom += (this.cam.targetZoom - this.cam.zoom) * lerp;

    // Move characters along waypoints
    for (const ent of this.entities.values()) {
      if (ent.waypoints.length > 0) {
        const next = ent.waypoints[0];
        const dx = next.x - ent.x;
        const dy = next.y - ent.y;
        const dist = Math.hypot(dx, dy);
        const step = ent.speed * dt;
        if (Math.abs(dx) > 1) ent.facing = dx >= 0 ? 1 : -1;
        if (dist <= step) {
          ent.x = next.x;
          ent.y = next.y;
          ent.waypoints.shift();
        } else {
          ent.x += (dx / dist) * step;
          ent.y += (dy / dist) * step;
        }
        ent.moving = true;
      } else {
        ent.moving = false;
      }
    }

    // Update temporary portals
    for (let i = this.portals.length - 1; i >= 0; i--) {
      this.portals[i].age += dt;
      if (this.portals[i].age >= this.portals[i].duration) {
        this.portals.splice(i, 1);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.95;
      p.vy *= 0.95;
    }
  }

  _render() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Deep Citadel Space backdrop
    ctx.fillStyle = "#080c13";
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // World transform
    ctx.translate(this.viewW / 2, this.viewH / 2);
    ctx.scale(this.cam.zoom, this.cam.zoom);
    ctx.translate(-this.cam.x, -this.cam.y);

    this._drawSpaceBackdrop(ctx);
    this._drawConcourse(ctx);
    this._drawAllRooms(ctx);
    this._drawRoomFurniture(ctx);
    this._drawEnergyTethers(ctx);

    // Temporary spawn portals on floor
    for (const p of this.portals) {
      const u = p.age / p.duration;
      const env = u < 0.2 ? u / 0.2 : u > 0.72 ? (1 - u) / 0.28 : 1;
      drawPortal(ctx, p.x, p.y, p.maxRadius * env, this.t * 1.6, env);
    }

    // Sort visible characters by Y for true 2.5D depth overlapping
    const visible = Array.from(this.entities.values())
      .filter((e) => this._isVisible(e))
      .sort((a, b) => a.y - b.y);

    for (const ent of visible) {
      const a = ent.data;
      const progress = a.stepsTotal > 0 ? a.stepsDone / a.stepsTotal : null;
      const ageRunning = a.isRunning && a.updateMs ? Date.now() - a.updateMs : 0;
      const stressed = a.runState === "RUN_STATE_CANCELLING" || (a.isSubagent && ageRunning > 5 * 60 * 1000);

      drawCharacter(ctx, {
        x: ent.x,
        y: ent.y,
        castKey: ent.cast.key,
        t: this.t,
        moving: ent.moving,
        facing: ent.facing,
        working: a.isRunning && !ent.moving,
        stressed,
        selected: ent.id === this.selectedAgentId,
        hovered: ent.id === this.hoveredAgentId,
        scale: a.isSubagent ? 0.88 : 1.05,
        progress,
        isRunning: a.isRunning,
      });

      this._drawNameplate(ctx, ent);
    }

    // Draw speech/focus bubbles on top layer with collision avoidance & room clamping
    const placedBubbles = [];
    for (const ent of visible) {
      const showBubble =
        ent.data.isRunning ||
        ent.id === this.selectedAgentId ||
        ent.id === this.hoveredAgentId;
      if (showBubble) {
        this._drawSpeechBubble(ctx, ent, placedBubbles);
      }
    }

    // Particles on top
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  _drawSpaceBackdrop(ctx) {
    // Subtle nebula glow behind the Citadel hull
    const neb = ctx.createRadialGradient(830, 520, 80, 830, 520, 950);
    neb.addColorStop(0, "rgba(25, 58, 48, 0.28)");
    neb.addColorStop(0.55, "rgba(18, 28, 48, 0.22)");
    neb.addColorStop(1, "rgba(8, 12, 19, 0)");
    ctx.fillStyle = neb;
    ctx.fillRect(-300, -200, WORLD_W + 600, WORLD_H + 400);

    // Twinkling multiverse stars
    for (const s of this.stars) {
      const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(this.t * 1.7 + s.phase));
      ctx.fillStyle = `rgba(216, 240, 232, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer Citadel platform hull
    ctx.fillStyle = "#0b121c";
    ctx.strokeStyle = "#1f3246";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(16, 16, WORLD_W - 32, WORLD_H - 32, 22);
    ctx.fill();
    ctx.stroke();
  }

  _drawConcourse(ctx) {
    // Central hallway between top and bottom wings
    ctx.fillStyle = "#0e1724";
    ctx.fillRect(40, 470, WORLD_W - 80, 36);

    // Glowing plasma floor conduits connecting Portal Nexus to all wings
    const pulse = 0.45 + 0.35 * Math.sin(this.t * 3.5);
    ctx.save();
    ctx.strokeStyle = `rgba(120, 245, 66, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -this.t * 28;
    ctx.beginPath();
    ctx.moveTo(290, 488);
    ctx.lineTo(1380, 488);
    ctx.stroke();
    ctx.restore();
  }

  _drawAllRooms(ctx) {
    for (const r of Object.values(ROOMS)) {
      ctx.save();

      // Room floor base
      ctx.fillStyle = r.floor;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 14);
      ctx.fill();

      // Subtle architectural tile grid clipped inside room
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 14);
      ctx.clip();

      ctx.strokeStyle = r.tile;
      ctx.lineWidth = 1;
      const step = 40;
      for (let gx = r.x + step; gx < r.x + r.w; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, r.y);
        ctx.lineTo(gx, r.y + r.h);
        ctx.stroke();
      }
      for (let gy = r.y + step; gy < r.y + r.h; gy += step) {
        ctx.beginPath();
        ctx.moveTo(r.x, gy);
        ctx.lineTo(r.x + r.w, gy);
        ctx.stroke();
      }

      // Top wall architectural depth band
      ctx.fillStyle = "rgba(6, 10, 16, 0.58)";
      ctx.fillRect(r.x, r.y, r.w, 52);

      // Quarantine hazard stripes
      if (r.id === "quarantine") {
        ctx.fillStyle = "rgba(255, 79, 109, 0.12)";
        for (let hx = r.x - 40; hx < r.x + r.w + 40; hx += 34) {
          ctx.beginPath();
          ctx.moveTo(hx, r.y);
          ctx.lineTo(hx + 16, r.y);
          ctx.lineTo(hx - 14, r.y + 52);
          ctx.lineTo(hx - 30, r.y + 52);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();

      // Room wall outline
      ctx.strokeStyle = r.border;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 14);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Doorway cutout indicator
      ctx.fillStyle = r.floor;
      if (r.id === "quarantine") {
        ctx.fillRect(r.door.x - 4, r.door.y - 22, 8, 44);
      } else {
        ctx.fillRect(r.door.x - 32, r.door.y - 4, 64, 8);
      }

      // Room Title Header
      ctx.fillStyle = r.accent;
      ctx.font = "700 16px 'Fredoka', 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(r.name, r.x + 18, r.y + 26);

      ctx.fillStyle = "#8ea3b5";
      ctx.font = "500 12px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(r.subtitle, r.x + 18, r.y + 43);

      // Count active occupants in this room
      let count = 0;
      for (const ent of this.entities.values()) {
        if (this._isVisible(ent) && ent.roomId === r.id) count++;
      }
      if (count > 0) {
        ctx.fillStyle = r.accent;
        ctx.font = "700 13px 'Plus Jakarta Sans', sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(`${count}`, r.x + r.w - 18, r.y + 30);
      }

      ctx.restore();
    }
  }

  _drawRoomFurniture(ctx) {
    // --- 1. RICK'S GARAGE LAB ---
    // Workbench desks with bubbling portal fluid flasks & oscilloscopes
    for (const dx of [140, 265, 390]) {
      this._drawLabDesk(ctx, dx, 152, "#78f542");
    }
    // Mega Seed containment jar on upper-left counter
    this._drawMegaSeedJar(ctx, 72, 134);
    // Oil stain under parked Space Cruiser
    ctx.save();
    ctx.fillStyle = "rgba(8, 12, 18, 0.55)";
    ctx.beginPath();
    ctx.ellipse(CRUISER_POS.x + 8, CRUISER_POS.y + 22, 68, 22, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const cruiserActive = this.stats.runningTotal > 0 || this.t < this.cruiserBoostUntil;
    drawSpaceCruiser(ctx, CRUISER_POS.x, CRUISER_POS.y, this.t, cruiserActive);
    drawPlumbus(ctx, PLUMBUS_POS.x, PLUMBUS_POS.y);

    // --- 2. CITADEL WAR ROOM (Council of Ricks Dais + Central Finite Curve) ---
    const wx = 830;
    const wy = 265;
    ctx.save();
    // Outer stepped council dais ring
    ctx.fillStyle = "#101927";
    ctx.strokeStyle = "rgba(247, 209, 84, 0.34)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(wx, wy, 134, 82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Illuminated Council seat consoles around the ring
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const sx = wx + Math.cos(a) * 118;
      const sy = wy + Math.sin(a) * 70;
      ctx.fillStyle = "#1e2e42";
      ctx.strokeStyle = "#f7d154";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(sx, sy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Main conference table
    ctx.fillStyle = "#172536";
    ctx.strokeStyle = "#3b5875";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(wx, wy, 102, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Central Finite Curve glowing golden-green holographic sphere!
    const holoGlow = ctx.createRadialGradient(wx, wy - 6, 4, wx, wy - 6, 58);
    holoGlow.addColorStop(0, "rgba(247, 209, 84, 0.52)");
    holoGlow.addColorStop(0.5, "rgba(120, 245, 66, 0.32)");
    holoGlow.addColorStop(1, "rgba(56, 217, 245, 0)");
    ctx.fillStyle = holoGlow;
    ctx.beginPath();
    ctx.arc(wx, wy - 6, 58, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#78f542";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(wx, wy - 8, 25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#f7d154";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(wx, wy - 8, 46, 14, 0.18 + Math.sin(this.t * 0.6) * 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#38d9f5";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(wx, wy - 8, 13, 27, this.t * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // --- 3. MICROVERSE ARCHIVES ---
    for (const bx of [1200, 1340, 1480]) {
      this._drawDataShelf(ctx, bx, 128);
    }
    // Rick's Hexagonal Microverse Car Battery Core!
    const bx = 1585;
    const by = 148;
    const loadRatio = Math.max(0.22, Math.min(1, (this.stats.microverseLoadPct || 15) / 100));
    ctx.save();
    const bglow = ctx.createRadialGradient(bx, by, 4, bx, by, 46 * loadRatio + 18);
    bglow.addColorStop(0, "rgba(56, 217, 245, 0.85)");
    bglow.addColorStop(0.55, "rgba(168, 85, 247, 0.32)");
    bglow.addColorStop(1, "rgba(56, 217, 245, 0)");
    ctx.fillStyle = bglow;
    ctx.beginPath();
    ctx.arc(bx, by, 58, 0, Math.PI * 2);
    ctx.fill();

    // Glass battery housing with top/bottom metallic caps
    ctx.fillStyle = "#0e2236";
    ctx.strokeStyle = "#38d9f5";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx - 21, by - 30, 42, 60, 8);
    ctx.fill();
    ctx.stroke();

    // Metal battery terminal caps
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = "#0a0e14";
    ctx.lineWidth = 1.5;
    ctx.fillRect(bx - 16, by - 36, 32, 7);
    ctx.strokeRect(bx - 16, by - 36, 32, 7);

    // Inner glowing energy plasma + tiny Gooble Box silhouette
    const fillH = Math.round(42 * loadRatio);
    const barGrad = ctx.createLinearGradient(bx, by + 22 - fillH, bx, by + 22);
    barGrad.addColorStop(0, "#67e8f9");
    barGrad.addColorStop(1, "#a855f7");
    ctx.fillStyle = barGrad;
    ctx.fillRect(bx - 13, by + 22 - fillH, 26, fillH);

    // Floating energy arc lines
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx - 10, by - 6 + Math.sin(this.t * 6) * 3);
    ctx.lineTo(bx, by - 12);
    ctx.lineTo(bx + 10, by - 4 - Math.sin(this.t * 6) * 3);
    ctx.stroke();
    ctx.restore();

    // --- 4. PORTAL NEXUS & MEESEEKS CHAMBER ---
    const nexusRadius = this.stats.runningTotal > 0 ? 60 : 44;
    drawPortal(ctx, 830, 760, nexusRadius, this.t, 0.96);

    drawMeeseeksBox(
      ctx,
      MEESEEKS_BOX_POS.x,
      MEESEEKS_BOX_POS.y,
      this.t,
      this.stats.runningMeeseeks ?? this.stats.meeseeksCount ?? 0
    );
    ctx.fillStyle = "#7dd3fc";
    ctx.font = "600 11px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Meeseeks Box", MEESEEKS_BOX_POS.x, MEESEEKS_BOX_POS.y + 30);

    // --- 5. TERMINAL BUNKER / INTERDIMENSIONAL CABLE ---
    for (const [tx, ty] of [
      [145, 600],
      [285, 600],
      [420, 600],
      [145, 750],
      [285, 750],
      [420, 750],
    ]) {
      this._drawTerminalDesk(ctx, tx, ty);
    }

    // Interdimensional Cable CRT TV with rabbit-ear antennas!
    ctx.save();
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(265, 938);
    ctx.lineTo(242, 916);
    ctx.moveTo(285, 938);
    ctx.lineTo(312, 916);
    ctx.stroke();
    ctx.fillStyle = "#78f542";
    ctx.beginPath();
    ctx.arc(242, 916, 2.8, 0, Math.PI * 2);
    ctx.arc(312, 916, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#0a111a";
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(74, 938, 430, 60, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#78f542";
    ctx.font = "700 12px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("INTERDIMENSIONAL CABLE TELEMETRY", 92, 960);
    ctx.fillStyle = "#cfe3d8";
    ctx.font = "500 12px 'Plus Jakarta Sans', sans-serif";
    const tokK = ((this.stats.totalRecentTokens || 0) / 1000).toFixed(1);
    ctx.fillText(
      `Active portals: ${this.stats.runningTotal || 0}   |   Meeseeks: ${this.stats.runningMeeseeks ?? this.stats.meeseeksCount ?? 0}   |   Recent tokens: ${tokK}k`,
      92,
      982
    );
    ctx.restore();

    // --- 6. BLIPS & CHITZ ARCADE LOUNGE ---
    const cabs = [
      { x: 1185, label: "ROY", color: "#f472b6" },
      { x: 1265, label: "FLURBO", color: "#38d9f5" },
      { x: 1345, label: "SQUANCH", color: "#f7d154" },
      { x: 1425, label: "ROY 2", color: "#78f542" },
    ];
    for (const cab of cabs) {
      this._drawArcadeCabinet(ctx, cab.x, 582, cab.label, cab.color);
    }
    // Retro purple Blips & Chitz lounge booth sofa
    ctx.save();
    ctx.fillStyle = "#4c1d95";
    ctx.strokeStyle = "#0a0e14";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(1505, 568, 112, 36, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#6d28d9";
    ctx.beginPath();
    ctx.roundRect(1510, 583, 102, 18, 5);
    ctx.fill();
    // Cushion seams
    ctx.strokeStyle = "#3b0764";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(1544, 583);
    ctx.lineTo(1544, 601);
    ctx.moveTo(1578, 583);
    ctx.lineTo(1578, 601);
    ctx.stroke();
    ctx.restore();

    // --- 7. ANATOMY PARK QUARANTINE BEACONS ---
    const pulse = 0.4 + 0.55 * (0.5 + 0.5 * Math.sin(this.t * 4.5));
    for (const qx of [1574, 1610]) {
      ctx.save();
      const qg = ctx.createRadialGradient(qx, 922, 2, qx, 922, 22);
      qg.addColorStop(0, `rgba(255, 79, 109, ${pulse.toFixed(2)})`);
      qg.addColorStop(1, "rgba(255, 79, 109, 0)");
      ctx.fillStyle = qg;
      ctx.beginPath();
      ctx.arc(qx, 922, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff4f6d";
      ctx.strokeStyle = "#0a0e14";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(qx, 922, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawMegaSeedJar(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "rgba(56, 217, 245, 0.14)";
    ctx.strokeStyle = "#38d9f5";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-11, -18, 22, 30, 6);
    ctx.fill();
    ctx.stroke();
    // Glowing green-brown Mega Seed inside jar
    ctx.fillStyle = "#65a30d";
    ctx.strokeStyle = "#0a0e14";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.quadraticCurveTo(8, -2, 0, 8);
    ctx.quadraticCurveTo(-8, -2, 0, -13);
    ctx.fill();
    ctx.stroke();
    // Metal lid
    ctx.fillStyle = "#475569";
    ctx.fillRect(-12, -22, 24, 5);
    ctx.strokeRect(-12, -22, 24, 5);
    ctx.restore();
  }

  _drawLabDesk(ctx, cx, cy, glowColor) {
    ctx.save();
    ctx.fillStyle = "#1c2a3a";
    ctx.strokeStyle = "#0a0e14";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 46, cy - 18, 92, 34, 6);
    ctx.fill();
    ctx.stroke();

    // Oscilloscope monitor with animated portal waveform!
    ctx.fillStyle = "#08121b";
    ctx.beginPath();
    ctx.roundRect(cx - 32, cy - 14, 52, 18, 3);
    ctx.fill();
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.strokeStyle = "#78f542";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const wx = cx - 28 + i * 4.4;
      const wy = cy - 5 + Math.sin(this.t * 4.5 + i * 0.9 + cx) * 4.2;
      if (i === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();

    // Bubbling Erlenmeyer Portal Fluid Flask!
    ctx.fillStyle = "#78f542";
    ctx.strokeStyle = "#0a0e14";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + 31, cy - 12);
    ctx.lineTo(cx + 35, cy - 12);
    ctx.lineTo(cx + 39, cy + 2);
    ctx.lineTo(cx + 27, cy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawDataShelf(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = "#13263a";
    ctx.strokeStyle = "#224666";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 45, y - 16, 90, 30, 5);
    ctx.fill();
    ctx.stroke();

    // Glowing archive crystal spines
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#38d9f5" : "#78f542";
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(this.t * 2 + i);
      ctx.fillRect(x - 36 + i * 13, y - 9, 7, 16);
    }
    ctx.restore();
  }

  _drawTerminalDesk(ctx, cx, cy) {
    ctx.save();
    ctx.fillStyle = "#152330";
    ctx.strokeStyle = "#0a0e14";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 44, cy - 16, 88, 30, 5);
    ctx.fill();
    ctx.stroke();

    // CRT screen with animated scrolling green lines
    ctx.fillStyle = "#081410";
    ctx.fillRect(cx - 32, cy - 12, 64, 18);
    ctx.strokeStyle = "#39d353";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx - 32, cy - 12, 64, 18);

    ctx.fillStyle = "#4ade80";
    for (let i = 0; i < 3; i++) {
      const w = 16 + ((Math.floor(this.t * 5 + i * 11 + cx) * 7) % 34);
      ctx.fillRect(cx - 28, cy - 9 + i * 5, w, 2.2);
    }
    ctx.restore();
  }

  _drawArcadeCabinet(ctx, cx, cy, label, color) {
    ctx.save();
    ctx.fillStyle = "#241b47";
    ctx.strokeStyle = "#0a0e14";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 24, cy - 22, 48, 42, 6);
    ctx.fill();
    ctx.stroke();

    // Marquee screen glow
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(cx - 18, cy - 16, 36, 14);
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#0a0e14";
    ctx.font = "800 8px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, cx, cy - 6);
    ctx.restore();
  }

  _drawEnergyTethers(ctx) {
    // Curved glowing cyan-green beam linking subagents (Meeseeks) to their parent Rick
    for (const ent of this.entities.values()) {
      if (!this._isVisible(ent) || !ent.data.isSubagent || !ent.data.parentId) continue;
      const parent = this.entities.get(ent.data.parentId);
      if (!parent || !this._isVisible(parent)) continue;

      const active = ent.data.isRunning || ent.id === this.selectedAgentId || parent.id === this.selectedAgentId;
      ctx.save();
      ctx.strokeStyle = ent.data.isRunning ? "#38d9f5" : "rgba(56, 217, 245, 0.22)";
      ctx.lineWidth = active ? 2.2 : 1.2;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -this.t * 34;

      const mx = (ent.x + parent.x) / 2;
      const my = (ent.y + parent.y) / 2 - 48;
      ctx.beginPath();
      ctx.moveTo(parent.x, parent.y - 26);
      ctx.quadraticCurveTo(mx, my, ent.x, ent.y - 24);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawNameplate(ctx, ent) {
    const a = ent.data;
    const isSel = ent.id === this.selectedAgentId;
    const isHov = ent.id === this.hoveredAgentId;
    const compact = !a.isRunning && !isSel && !isHov && this.cam.zoom < 0.92;
    const maxLen = compact ? 15 : 24;
    const rawTitle = String(a.title || "Agent");
    const label = rawTitle.length > maxLen ? `${rawTitle.slice(0, maxLen - 2)}..` : rawTitle;
    const prov = a.provider || a.source || "antigravity";
    const provColor =
      prov === "codex" ? "#60a5fa" : prov === "claude" ? "#f59e0b" : "#78f542";

    ctx.save();
    ctx.font = isSel
      ? "700 11.5px 'Plus Jakarta Sans', sans-serif"
      : compact
        ? "600 10px 'Plus Jakarta Sans', sans-serif"
        : "600 11px 'Plus Jakarta Sans', sans-serif";
    const tw = ctx.measureText(label).width;
    const dotSpace = 10;
    const pw = tw + 14 + dotSpace;
    const ph = compact ? 17 : 20;
    const px = ent.x - pw / 2;
    const py = ent.y + 8;

    ctx.fillStyle = isSel ? "rgba(18, 36, 26, 0.94)" : "rgba(10, 15, 24, 0.86)";
    ctx.strokeStyle = isSel
      ? "#78f542"
      : a.isRunning
        ? provColor
        : "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = isSel ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 6);
    ctx.fill();
    ctx.stroke();

    // Provider indicator dot
    ctx.fillStyle = provColor;
    ctx.beginPath();
    ctx.arc(px + 9, py + ph / 2, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = a.isRunning || isSel || isHov ? "#edf6f0" : "#9db0c0";
    ctx.textAlign = "left";
    ctx.fillText(label, px + 16, py + (compact ? 12 : 14));
    ctx.restore();
  }

  _drawSpeechBubble(ctx, ent, placedBubbles = []) {
    const a = ent.data;
    const text = String(a.bubbleText || ent.cast.quote || "");
    const clipped = text.length > 34 ? `${text.slice(0, 32)}...` : text;

    ctx.save();
    ctx.font = "600 11px 'Plus Jakarta Sans', sans-serif";
    const tw = ctx.measureText(clipped).width;
    const bw = Math.max(80, tw + 18);
    const bh = 25;

    // Clamp horizontally inside world/room bounds so bubbles stay cleanly inside walls
    const room = ROOMS[ent.roomId];
    const minX = room ? room.x + 10 : 24;
    const maxX = room ? room.x + room.w - bw - 10 : WORLD_W - bw - 24;
    let bx = Math.max(minX, Math.min(maxX, ent.x - bw / 2));
    let by = ent.y - 108;

    // Deconflict overlapping bubbles vertically
    for (let attempt = 0; attempt < 4; attempt++) {
      const collides = placedBubbles.some(
        (b) => bx < b.x + b.w + 8 && bx + bw + 8 > b.x && by < b.y + b.h + 6 && by + bh + 6 > b.y
      );
      if (!collides) break;
      by -= bh + 8;
    }
    placedBubbles.push({ x: bx, y: by, w: bw, h: bh });

    // Bubble fill
    ctx.fillStyle = a.runState === "RUN_STATE_CANCELLING"
      ? "#3a1320"
      : a.isSubagent
        ? "#0b2433"
        : "#0e221b";
    ctx.strokeStyle = a.runState === "RUN_STATE_CANCELLING"
      ? "#ff4f6d"
      : a.isSubagent
        ? "#38d9f5"
        : "#78f542";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 8);
    ctx.fill();
    ctx.stroke();

    // Pointer triangle anchored cleanly inside bubble width
    const ptrX = Math.max(bx + 12, Math.min(bx + bw - 12, ent.x));
    ctx.beginPath();
    ctx.moveTo(ptrX - 5, by + bh);
    ctx.lineTo(ptrX, by + bh + 6);
    ctx.lineTo(ptrX + 5, by + bh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#edf6f0";
    ctx.textAlign = "center";
    ctx.fillText(clipped, bx + bw / 2, by + 16.5);
    ctx.restore();
  }

  destroy() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener("resize", this._onResize);
    this.canvas.removeEventListener("pointerdown", this._onPointerDown);
    this.canvas.removeEventListener("pointermove", this._onPointerMove);
    this.canvas.removeEventListener("pointerup", this._onPointerUp);
    this.canvas.removeEventListener("pointercancel", this._onPointerCancel);
    this.canvas.removeEventListener("wheel", this._onWheel);
  }
}
