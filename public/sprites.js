/**
 * Citadel of Agents — 1:1 Rick & Morty Animation-Style Character & Prop Sprite Renderer.
 *
 * Renders high-resolution, flat cel-shaded Adult Swim-style transparent WebP sprites
 * with smooth 60fps walk-hop, lean, squash-and-stretch, facing flip, selection rings,
 * mission progress arcs, swirling portals, and crisp head-cropped portrait avatars.
 */

export const CAST = [
  {
    key: "rick",
    name: "Rick C-137",
    tag: "Chief Scientist",
    accent: "#78f542",
    quote: "Wubba lubba dub-dub!",
  },
  {
    key: "morty",
    name: "Morty Prime",
    tag: "Sidekick Runner",
    accent: "#f7d154",
    quote: "Aw jeez, okay, on it!",
  },
  {
    key: "summer",
    name: "Summer Smith",
    tag: "Ops Specialist",
    accent: "#f472b6",
    quote: "Literally fixing your mess.",
  },
  {
    key: "pickle_rick",
    name: "Pickle Rick",
    tag: "Solenya Mode",
    accent: "#5ad43a",
    quote: "I turned myself into an agent!",
  },
  {
    key: "evil_morty",
    name: "President Morty",
    tag: "Citadel Tactician",
    accent: "#eab308",
    quote: "Everything is going to plan.",
  },
  {
    key: "birdperson",
    name: "Birdperson",
    tag: "Systems Guardian",
    accent: "#94a3b8",
    quote: "In bird culture, bugs are rude.",
  },
  {
    key: "poopy",
    name: "Mr. Poopybutthole",
    tag: "Longtime Pal",
    accent: "#fbbf24",
    quote: "Ooo-wee! Look at those diffs!",
  },
  {
    key: "tiny_rick",
    name: "Tiny Rick",
    tag: "Sprint Specialist",
    accent: "#60a5fa",
    quote: "I'm Tiny Rick! Let's ship!",
  },
  {
    key: "beth",
    name: "Space Beth",
    tag: "Rebel Engineer",
    accent: "#fb7185",
    quote: "Cutting straight to the root cause.",
  },
  {
    key: "squanchy",
    name: "Squanchy",
    tag: "Wildcard Hacker",
    accent: "#f59e0b",
    quote: "I squanch this codebase!",
  },
  {
    key: "doofus_rick",
    name: "Doofus Rick",
    tag: "Friendly Helper",
    accent: "#67e8f9",
    quote: "I made ovenless brownies!",
  },
  {
    key: "jerry",
    name: "Jerry Smith",
    tag: "Appley Awards",
    accent: "#4ade80",
    quote: "Hungry for... clean builds?",
  },
];

export const MEESEEKS_CAST = {
  key: "meeseeks",
  name: "Mr. Meeseeks",
  tag: "Subagent Worker",
  accent: "#38d9f5",
  quote: "I'm Mr. Meeseeks, look at me!",
};

export const BUTTERBOT_CAST = {
  key: "butter_bot",
  name: "Butter Bot",
  tag: "Research Drone",
  accent: "#cbd5e1",
  quote: "What is my purpose?",
};

const CAST_BY_KEY = new Map(
  [...CAST, MEESEEKS_CAST, BUTTERBOT_CAST].map((c) => [c.key, c])
);

const DEMO_CAST_HINTS = [
  ["demo-rick", "rick"],
  ["demo-morty", "morty"],
  ["demo-pickle", "pickle_rick"],
  ["demo-evil-morty", "evil_morty"],
  ["demo-birdperson", "birdperson"],
  ["demo-summer", "summer"],
  ["demo-poopy", "poopy"],
  ["demo-beth", "beth"],
  ["demo-squanchy", "squanchy"],
  ["demo-tiny-rick", "tiny_rick"],
  ["demo-doofus", "doofus_rick"],
  ["demo-jerry", "jerry"],
];

function hashString(str) {
  const s = String(str ?? "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function assignCharacter(agent) {
  if (!agent) return CAST[0];
  if (agent.castKey && CAST_BY_KEY.has(agent.castKey)) {
    return CAST_BY_KEY.get(agent.castKey);
  }
  if (agent.isSubagent) {
    const title = String(agent.title || "").toLowerCase();
    if (
      title.includes("browser") ||
      title.includes("research") ||
      title.includes("critic") ||
      title.includes("qa")
    ) {
      return hashString(agent.id) % 3 === 0 ? BUTTERBOT_CAST : MEESEEKS_CAST;
    }
    return MEESEEKS_CAST;
  }
  if (agent.isSelf) {
    return CAST[0];
  }
  const idLower = String(agent.id || "").toLowerCase();
  for (const [prefix, key] of DEMO_CAST_HINTS) {
    if (idLower.startsWith(prefix) && CAST_BY_KEY.has(key)) {
      return CAST_BY_KEY.get(key);
    }
  }
  const idx = (hashString(agent.id) % (CAST.length - 1)) + 1;
  return CAST[idx];
}

// ============================================================================
// High-DPI WebP Sprite Registry & Async Preloader
// ============================================================================

const SPRITE_VERSION = "rm-cel-1";

/**
 * Per-sprite show-accurate world height (world px at scale=1), foot pivot X ratio,
 * and portrait crop box (normalized source fractions [sx, sy, sw, sh]) for Roster/Scanner avatars.
 */
const SPRITE_SPECS = {
  rick: {
    height: 92,
    footX: 0.44,
    shadowRx: 17,
    portrait: [0.02, 0.0, 0.96, 0.36],
  },
  morty: {
    height: 76,
    footX: 0.51,
    shadowRx: 15,
    portrait: [0.02, 0.0, 0.96, 0.38],
  },
  summer: {
    height: 85,
    footX: 0.47,
    shadowRx: 15,
    portrait: [0.1, 0.0, 0.78, 0.36],
  },
  pickle_rick: {
    height: 82,
    footX: 0.45,
    shadowRx: 21,
    portrait: [0.28, 0.01, 0.48, 0.44],
  },
  evil_morty: {
    height: 76,
    footX: 0.41,
    shadowRx: 15,
    portrait: [0.0, 0.0, 0.78, 0.37],
  },
  birdperson: {
    height: 96,
    footX: 0.52,
    shadowRx: 22,
    portrait: [0.27, 0.0, 0.48, 0.36],
  },
  poopy: {
    height: 86,
    footX: 0.45,
    shadowRx: 16,
    portrait: [0.16, 0.0, 0.62, 0.50],
  },
  tiny_rick: {
    height: 76,
    footX: 0.47,
    shadowRx: 17,
    portrait: [0.18, 0.0, 0.66, 0.45],
  },
  beth: {
    height: 88,
    footX: 0.49,
    shadowRx: 16,
    portrait: [0.08, 0.0, 0.84, 0.34],
  },
  squanchy: {
    height: 74,
    footX: 0.49,
    shadowRx: 18,
    portrait: [0.14, 0.0, 0.78, 0.52],
  },
  doofus_rick: {
    height: 90,
    footX: 0.36,
    shadowRx: 17,
    portrait: [0.02, 0.0, 0.66, 0.34],
  },
  jerry: {
    height: 88,
    footX: 0.48,
    shadowRx: 15,
    portrait: [0.0, 0.0, 1.0, 0.35],
  },
  meeseeks: {
    height: 90,
    footX: 0.45,
    shadowRx: 16,
    portrait: [0.18, 0.0, 0.56, 0.37],
  },
  meeseeks_stressed: {
    height: 90,
    footX: 0.43,
    shadowRx: 16,
    portrait: [0.18, 0.0, 0.66, 0.40],
  },
  butter_bot: {
    height: 58,
    footX: 0.43,
    shadowRx: 17,
    portrait: [0.12, 0.0, 0.84, 0.56],
  },
  prop_space_cruiser: { height: 92, footX: 0.5, shadowRx: 58 },
  prop_meeseeks_box: { height: 52, footX: 0.5, shadowRx: 22 },
  prop_plumbus: { height: 46, footX: 0.47, shadowRx: 13 },
  prop_microverse_battery: { height: 86, footX: 0.49, shadowRx: 24 },
  prop_roy_arcade: { height: 80, footX: 0.48, shadowRx: 24 },
};

const spriteImages = new Map();
const readyListeners = new Set();
const avatarCache = new Map();
const MAX_AVATAR_CACHE = 128;

let preloadStarted = false;
let settledCount = 0;
let loadedCount = 0;
const totalSprites = Object.keys(SPRITE_SPECS).length;

function notifySpriteReady() {
  for (const fn of Array.from(readyListeners)) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

export function onSpritesReady(cb) {
  if (typeof cb !== "function") return () => {};
  readyListeners.add(cb);
  if (loadedCount > 0 || settledCount >= totalSprites) {
    queueMicrotask(() => {
      if (!readyListeners.has(cb)) return;
      try {
        cb();
      } catch {
        // ignore listener errors
      }
    });
  }
  return () => readyListeners.delete(cb);
}

export function preloadSprites() {
  if (preloadStarted || typeof Image === "undefined") return;
  preloadStarted = true;
  let notifyScheduled = false;

  const scheduleNotify = () => {
    if (notifyScheduled) return;
    notifyScheduled = true;
    setTimeout(() => {
      notifyScheduled = false;
      notifySpriteReady();
    }, 40);
  };

  for (const key of Object.keys(SPRITE_SPECS)) {
    const img = new Image();
    img.decoding = "async";
    let settled = false;
    const markSettled = (ok) => {
      if (settled) return;
      settled = true;
      settledCount += 1;
      if (ok) loadedCount += 1;
      if (ok || settledCount >= totalSprites) {
        scheduleNotify();
      }
    };
    img.onload = () => markSettled(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => markSettled(false);
    img.src = `/sprites/${key}.webp?v=${SPRITE_VERSION}`;
    spriteImages.set(key, img);
    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      markSettled(true);
    }
  }
}

function getReadySprite(key) {
  if (!preloadStarted) preloadSprites();
  const img = spriteImages.get(key);
  if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) return img;
  return null;
}

// ============================================================================
// Main Character Renderer (1:1 Illustrated Sprites + Lively 2D Rig Motion)
// ============================================================================

export function drawCharacter(ctx, opts) {
  const {
    x,
    y,
    castKey,
    t = 0,
    moving = false,
    facing = 1,
    working = false,
    stressed = false,
    selected = false,
    hovered = false,
    scale = 1,
    progress = null,
    isRunning = false,
  } = opts;

  const spriteKey =
    castKey === "meeseeks" && stressed
      ? "meeseeks_stressed"
      : SPRITE_SPECS[castKey]
        ? castKey
        : "rick";
  const spec = SPRITE_SPECS[spriteKey] || SPRITE_SPECS.rick;
  const img = getReadySprite(spriteKey);

  // Expressive Adult Swim 2D walk-hop, waddle tilt, idle breathing & stressed shiver
  const phase = t * 11;
  const walkHop = moving ? Math.abs(Math.sin(phase)) * 5.2 : 0;
  const walkTilt = moving ? Math.sin(phase) * 0.068 : 0;
  const stressShakeX = stressed ? Math.sin(t * 42) * 1.4 : 0;
  const workTilt = !moving && working ? Math.sin(t * 6.5) * 0.024 : 0;
  const breathY = moving
    ? 1 + Math.cos(phase * 2) * 0.025
    : working
      ? 1 + Math.sin(t * 5.5) * 0.018
      : 1 + Math.sin(t * 2.2) * 0.01;
  const breathX = 1 / Math.sqrt(breathY);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft ground shadow (shrinks subtly at top of walk hop)
  const shadowScale = 1 - walkHop * 0.025;
  ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
  ctx.beginPath();
  ctx.ellipse(0, 2.5, spec.shadowRx * shadowScale, 6.8 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Active aura, selection ring, & mission step progress arc
  if (selected || hovered || isRunning) {
    const ringColor = selected
      ? "#78f542"
      : hovered
        ? "#f7d154"
        : castKey === "meeseeks"
          ? "#38d9f5"
          : castKey === "evil_morty"
            ? "#facc15"
            : "#39d353";
    const rx = Math.max(21, spec.shadowRx + 5);
    ctx.save();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = selected ? 2.6 : 1.7;
    ctx.globalAlpha = selected ? 0.96 : hovered ? 0.82 : 0.45 + Math.sin(t * 4) * 0.2;
    ctx.beginPath();
    ctx.ellipse(0, 2.5, selected ? rx + 3 : rx, selected ? 10.2 : 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (Number.isFinite(progress) && progress > 0) {
      ctx.globalAlpha = 0.96;
      ctx.strokeStyle = "#f7d154";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(
        0,
        2.5,
        rx + 4.5,
        11.2,
        0,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress)
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  if (img) {
    const drawH = spec.height;
    const drawW = drawH * (img.naturalWidth / img.naturalHeight);

    ctx.save();
    ctx.translate(stressShakeX, -walkHop);
    ctx.scale(facing * breathX, breathY);
    ctx.rotate(walkTilt + workTilt);

    // Subtle crisp drop highlight when selected or hovered
    if (selected || hovered) {
      ctx.shadowColor = selected ? "rgba(120, 245, 66, 0.65)" : "rgba(247, 209, 84, 0.55)";
      ctx.shadowBlur = 10;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, -drawW * spec.footX, -drawH + 2, drawW, drawH);
    ctx.restore();
  } else {
    // Brief pulsing portal placeholder while WebP streams in (~10ms on localhost)
    ctx.save();
    ctx.fillStyle = "rgba(120, 245, 66, 0.25)";
    ctx.strokeStyle = "#78f542";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -34, 14, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// Crisp Head-Cropped Portrait Avatar Renderer (for Roster & Portal Scanner!)
// ============================================================================

export function getCharacterAvatarUrl(castKey, opts = {}) {
  const safeOpts = opts || {};
  const stressed = Boolean(safeOpts.stressed);
  const resolvedCast = CAST_BY_KEY.get(castKey) || CAST[0];
  const spriteKey =
    resolvedCast.key === "meeseeks" && stressed ? "meeseeks_stressed" : resolvedCast.key;
  const rawSize = Number(safeOpts.size);
  const size = Number.isFinite(rawSize)
    ? Math.max(16, Math.min(256, Math.round(rawSize)))
    : 64;

  const img = getReadySprite(spriteKey);
  if (!img || typeof document === "undefined") return "";

  const cacheKey = `${spriteKey}:${size}`;
  if (avatarCache.has(cacheKey)) return avatarCache.get(cacheKey);

  const spec = SPRITE_SPECS[spriteKey] || SPRITE_SPECS.rick;
  const [px, py, pw, ph] = spec.portrait || [0.05, 0.0, 0.9, 0.42];
  const sx = img.naturalWidth * px;
  const sy = img.naturalHeight * py;
  const sw = img.naturalWidth * pw;
  const sh = img.naturalHeight * ph;
  if (!(sw > 0 && sh > 0)) return "";

  const dpr = 2;
  const canvas = document.createElement("canvas");
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.scale(dpr, dpr);

  // Rich Citadel dark portrait backdrop with subtle character accent halo
  const bg = ctx.createRadialGradient(size * 0.5, size * 0.38, 2, size * 0.5, size * 0.5, size * 0.62);
  bg.addColorStop(0, "rgba(30, 46, 66, 0.96)");
  bg.addColorStop(1, "rgba(10, 15, 24, 0.99)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = resolvedCast.accent || "#78f542";
  ctx.beginPath();
  ctx.arc(size / 2, size * 0.45, size * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Fit portrait crop cleanly inside the square avatar with slight top padding
  const pad = size * 0.06;
  const avail = size - pad * 2;
  const fit = Math.min(avail / sw, avail / sh);
  const dw = sw * fit;
  const dh = sh * fit;
  const dx = (size - dw) / 2;
  const dy = pad + (avail - dh) * 0.35;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);

  const url = canvas.toDataURL("image/png");
  if (avatarCache.size >= MAX_AVATAR_CACHE) {
    const oldestKey = avatarCache.keys().next().value;
    avatarCache.delete(oldestKey);
  }
  avatarCache.set(cacheKey, url);
  return url;
}

// ============================================================================
// Iconic Rick & Morty World Props (1:1 Illustrated Sprites + Dynamic VFX!)
// ============================================================================

/**
 * Swirling Rick & Morty interdimensional green portal with floating outer splatter droplets.
 */
export function drawPortal(ctx, x, y, radius, t, alpha = 1) {
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  if (radius <= 1 || clampedAlpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = clampedAlpha;

  const glow = ctx.createRadialGradient(0, 0, radius * 0.12, 0, 0, radius * 1.55);
  glow.addColorStop(0, "rgba(232, 255, 148, 0.94)");
  glow.addColorStop(0.42, "rgba(120, 245, 66, 0.72)");
  glow.addColorStop(0.76, "rgba(22, 163, 74, 0.30)");
  glow.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.55, radius * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(1, 0.68);
  ctx.rotate(t * 1.15);

  const layers = [
    { r: radius * 1.02, color: "#117a37", wobble: 0.14, freq: 7, phase: 0 },
    { r: radius * 0.87, color: "#34d33c", wobble: 0.17, freq: 6, phase: 1.4 },
    { r: radius * 0.66, color: "#a3ff3b", wobble: 0.19, freq: 5, phase: 2.8 },
    { r: radius * 0.38, color: "#e9ff9e", wobble: 0.14, freq: 4, phase: 4.1 },
    { r: radius * 0.18, color: "#faffd6", wobble: 0.08, freq: 3, phase: 5.0 },
  ];

  for (const layer of layers) {
    ctx.beginPath();
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const r =
        layer.r *
        (1 +
          Math.sin(a * layer.freq + t * 3.2 + layer.phase) * layer.wobble +
          Math.cos(a * (layer.freq - 2) - t * 2.1) * (layer.wobble * 0.4));
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.fill();
  }

  ctx.strokeStyle = "#0a5727";
  ctx.lineWidth = Math.max(1.5, radius * 0.075);
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const startA = (i * Math.PI * 2) / 5 + t * 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (0.42 + (i % 2) * 0.24), startA, startA + 0.95);
    ctx.stroke();
  }

  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7 - t * 0.5;
    const dist = radius * (1.06 + 0.12 * Math.sin(t * 3 + i * 1.7));
    const dr = Math.max(1.6, radius * (0.065 + (i % 3) * 0.018));
    ctx.fillStyle = i % 2 === 0 ? "#84f542" : "#22c55e";
    ctx.beginPath();
    ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, dr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Rick's 1:1 illustrated Space Cruiser with hovering animation, warm headlight cones,
 * and glowing neon-green rear plasma thrusters!
 */
export function drawSpaceCruiser(ctx, x, y, t, powered = true) {
  ctx.save();
  ctx.translate(x, y);

  // Ground hover shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
  ctx.beginPath();
  ctx.ellipse(0, 26, 72, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  const hover = powered ? Math.sin(t * 2.5) * 3.2 : 0;
  ctx.translate(0, hover);

  // Dynamic headlight beams & rear plasma glow when powered
  if (powered) {
    ctx.save();
    const beam = ctx.createLinearGradient(54, 10, 132, 34);
    beam.addColorStop(0, "rgba(254, 240, 138, 0.36)");
    beam.addColorStop(1, "rgba(254, 240, 138, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(46, 0);
    ctx.lineTo(132, 6);
    ctx.lineTo(118, 56);
    ctx.lineTo(36, 26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    for (const [tx, ty] of [
      [-62, -14],
      [-46, -24],
    ]) {
      const thr = ctx.createRadialGradient(tx, ty, 2, tx - 8, ty - 2, 22);
      thr.addColorStop(0, "rgba(232, 255, 148, 0.95)");
      thr.addColorStop(0.45, "rgba(120, 245, 66, 0.65)");
      thr.addColorStop(1, "rgba(120, 245, 66, 0)");
      ctx.fillStyle = thr;
      ctx.beginPath();
      ctx.arc(tx - 6, ty - 2, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const img = getReadySprite("prop_space_cruiser");
  if (img) {
    const drawW = 156;
    const drawH = drawW * (img.naturalHeight / img.naturalWidth);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, -drawW / 2, -drawH * 0.68, drawW, drawH);
  } else {
    // Fallback saucer silhouette while WebP loads or if unavailable
    ctx.fillStyle = "#64748b";
    ctx.strokeStyle = "#0a0e14";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 58, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(186, 230, 253, 0.72)";
    ctx.beginPath();
    ctx.ellipse(0, -14, 30, 18, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Clickable 1:1 illustrated Meeseeks Box with active cyan summon glow!
 */
export function drawMeeseeksBox(ctx, x, y, t, activeCount = 0) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = "rgba(0, 0, 0, 0.44)";
  ctx.beginPath();
  ctx.ellipse(0, 18, 25, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  if (activeCount > 0) {
    const pulse = 0.5 + 0.2 * Math.sin(t * 6);
    const g = ctx.createRadialGradient(0, -4, 4, 0, -4, 44);
    g.addColorStop(0, `rgba(56, 217, 245, ${pulse.toFixed(2)})`);
    g.addColorStop(1, "rgba(56, 217, 245, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -4, 44, 0, Math.PI * 2);
    ctx.fill();
  }

  const img = getReadySprite("prop_meeseeks_box");
  if (img) {
    const drawH = 54;
    const drawW = drawH * (img.naturalWidth / img.naturalHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, -drawW / 2, -drawH * 0.66, drawW, drawH);
  } else {
    ctx.fillStyle = "#0ea5e9";
    ctx.strokeStyle = "#0a0e14";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-18, -22, 36, 36, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.arc(0, -10, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Show-accurate illustrated Plumbus on a lab display pedestal!
 */
export function drawPlumbus(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = "#1e293b";
  ctx.strokeStyle = "#0a0e14";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const img = getReadySprite("prop_plumbus");
  if (img) {
    const drawH = 48;
    const drawW = drawH * (img.naturalWidth / img.naturalHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, -drawW / 2, -drawH + 10, drawW, drawH);
  } else {
    ctx.fillStyle = "#f4a6b8";
    ctx.strokeStyle = "#0a0e14";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -8, 10, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Rick's illustrated Microverse Car Battery with dynamic load-scaled energy bloom!
 */
export function drawMicroverseBattery(ctx, x, y, t, loadRatio = 0.5) {
  const clamped = Math.max(0.22, Math.min(1, Number(loadRatio) || 0.22));
  ctx.save();
  ctx.translate(x, y);

  const glowR = 44 * clamped + 22 + Math.sin(t * 4) * 3;
  const g = ctx.createRadialGradient(0, -6, 4, 0, -6, glowR);
  g.addColorStop(0, "rgba(56, 217, 245, 0.72)");
  g.addColorStop(0.55, "rgba(168, 85, 247, 0.32)");
  g.addColorStop(1, "rgba(56, 217, 245, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, -6, glowR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.ellipse(0, 34, 24, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const img = getReadySprite("prop_microverse_battery");
  if (img) {
    const drawH = 90;
    const drawW = drawH * (img.naturalWidth / img.naturalHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, -drawW / 2, -drawH * 0.6, drawW, drawH);
  } else {
    ctx.fillStyle = "#0e2236";
    ctx.strokeStyle = "#38d9f5";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-18, -32, 36, 62, 6);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Blips & Chitz "ROY: A Life Well Lived" illustrated arcade cabinet with VR visor!
 */
export function drawRoyArcade(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = "rgba(0, 0, 0, 0.44)";
  ctx.beginPath();
  ctx.ellipse(0, 30, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const img = getReadySprite("prop_roy_arcade");
  if (img) {
    const drawH = 68;
    const drawW = drawH * (img.naturalWidth / img.naturalHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, -drawW / 2, -drawH * 0.68, drawW, drawH);
  } else {
    ctx.fillStyle = "#241b47";
    ctx.strokeStyle = "#f472b6";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-22, -32, 44, 58, 6);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
