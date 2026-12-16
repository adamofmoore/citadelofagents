/**
 * Citadel of Agents — Authentic Rick & Morty Character Cast, Custom Illustrated Canvas 2D Sprites,
 * Swirling Interdimensional Portals, Space Cruiser, Meeseeks Box & Iconic Props.
 *
 * Art direction: faithful Adult Swim / Rick & Morty 2D vector illustration language —
 * crisp ink outlines, Path2D-clipped cel shading, authentic organic scribble pupils,
 * distinct character anatomy & proportions, and show-accurate outfits & gadgets.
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
// Shared Authentic Rick & Morty Illustration Primitives
// ============================================================================

const INK = "#111419";

/**
 * Fill a Path2D, apply clipped interior shading/details, and cleanly stroke the original Path2D.
 * Prevents Canvas2D clip/stroke path-overwrite artifacts!
 */
function fillShadeStroke(ctx, shapePath, fillStyle, strokeWidth, shadeFn) {
  ctx.save();
  ctx.fillStyle = fillStyle;
  ctx.fill(shapePath);
  if (shadeFn) {
    ctx.save();
    ctx.clip(shapePath);
    shadeFn(ctx);
    ctx.restore();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = strokeWidth;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke(shapePath);
  ctx.restore();
}

/**
 * Outlined capsule limb (draws outer ink pass first, then inner fill pass on top).
 */
function drawLimb(ctx, x1, y1, x2, y2, width, fillColor, outlineWidth = 2.6) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + outlineWidth;
  ctx.stroke();
  ctx.strokeStyle = fillColor;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

/**
 * Two-segment curved limb with crisp continuous outer ink outline.
 */
function drawBentLimb(ctx, x1, y1, mx, my, x2, y2, width, fillColor, outlineWidth = 2.5) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + outlineWidth;
  ctx.stroke();
  ctx.strokeStyle = fillColor;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

function drawHand(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawShoe(ctx, x, y, rx, ry, color, soleColor = "#cbd5e1") {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x + 1.2, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (soleColor) {
    ctx.strokeStyle = soleColor;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - rx + 2.4, y + ry * 0.45);
    ctx.lineTo(x + rx - 0.2, y + ry * 0.45);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Authentic Rick & Morty organic star/blotch pupil!
 * Compact, crisp, and unmistakable (a tight 6-lobed ink-blot asterisk, never an X).
 */
function drawRMPupil(ctx, x, y, radius = 1.15) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = INK;
  ctx.beginPath();
  const lobes = 6;
  for (let i = 0; i < lobes * 2; i++) {
    const a = (i / (lobes * 2)) * Math.PI * 2 + 0.2;
    const r = i % 2 === 0 ? radius * (1.05 + (i % 3) * 0.14) : radius * 0.56;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Expressive Rick & Morty eyes with Path2D-clipped half-lids, under-eye bags,
 * bloodshot veins, eyelashes, angry brows, or Evil Morty's eyepatch.
 */
function drawRMEyes(ctx, opts) {
  const {
    cx,
    cy,
    sep = 4.2,
    rx = 3.8,
    ry = 3.9,
    pupilX = 0.75,
    pupilY = 0.2,
    pupilSize = 1.12,
    blink = false,
    lid = 0,
    lidColor = "#e5dcd2",
    bags = false,
    bloodshot = false,
    lashes = false,
    angry = false,
    worried = false,
    eyePatch = false,
    sclera = "#ffffff",
  } = opts;

  const drawSingleEye = (ex, isRightEye) => {
    if (bags) {
      ctx.save();
      ctx.strokeStyle = "rgba(68, 76, 88, 0.6)";
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(ex, cy + 1.3, rx * 0.92, 0.2 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    if (eyePatch && isRightEye) {
      ctx.save();
      ctx.strokeStyle = "#181c24";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ex - rx * 0.6, cy - ry * 0.7);
      ctx.lineTo(cx - sep - rx - 4.2, cy - ry - 3.2);
      ctx.moveTo(ex + rx * 0.7, cy - ry * 0.2);
      ctx.lineTo(ex + rx + 4.4, cy - ry * 0.8);
      ctx.stroke();

      ctx.fillStyle = "#141820";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(ex, cy + 0.3, rx + 0.9, ry + 0.5, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(ex - 0.8, cy - 0.8, rx * 0.5, Math.PI * 1.1, Math.PI * 1.65);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (blink) {
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - rx * 0.85, cy + 0.4);
      ctx.quadraticCurveTo(ex, cy + 1.6, ex + rx * 0.85, cy + 0.4);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const eyePath = new Path2D();
    eyePath.ellipse(ex, cy, rx, ry, 0, 0, Math.PI * 2);

    fillShadeStroke(ctx, eyePath, sclera, 1.5, (c) => {
      if (bloodshot) {
        c.strokeStyle = "rgba(220, 38, 38, 0.72)";
        c.lineWidth = 0.75;
        c.beginPath();
        c.moveTo(ex - rx, cy + 0.5);
        c.lineTo(ex - rx * 0.45, cy + 1.1);
        c.moveTo(ex + rx, cy - 0.3);
        c.lineTo(ex + rx * 0.5, cy + 0.4);
        c.stroke();
      }

      drawRMPupil(c, ex + pupilX, cy + pupilY + lid * 1.1, pupilSize);

      if (lid > 0) {
        const lidBottom = cy - ry + ry * 2 * lid;
        c.fillStyle = lidColor;
        c.fillRect(ex - rx - 1, cy - ry - 1, rx * 2 + 2, ry * 2 * lid + 1);
        c.strokeStyle = INK;
        c.lineWidth = 1.45;
        c.beginPath();
        if (angry) {
          const tilt = isRightEye ? -1.4 : 1.4;
          c.moveTo(ex - rx - 1, lidBottom - tilt);
          c.lineTo(ex + rx + 1, lidBottom + tilt);
        } else {
          c.moveTo(ex - rx - 1, lidBottom);
          c.lineTo(ex + rx + 1, lidBottom);
        }
        c.stroke();
      }
    });

    if (lashes) {
      ctx.save();
      const side = isRightEye ? 1 : -1;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex + side * (rx - 0.3), cy - ry * 0.42);
      ctx.lineTo(ex + side * (rx + 2.3), cy - ry * 0.85);
      ctx.moveTo(ex + side * (rx - 0.1), cy - ry * 0.08);
      ctx.lineTo(ex + side * (rx + 2.0), cy - ry * 0.32);
      ctx.stroke();
      ctx.restore();
    }
  };

  drawSingleEye(cx - sep, false);
  drawSingleEye(cx + sep, true);

  if (angry && !lid) {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - sep - rx, cy - ry - 2.2);
    ctx.lineTo(cx - 0.8, cy - ry + 0.6);
    if (!eyePatch) {
      ctx.moveTo(cx + sep + rx, cy - ry - 2.2);
      ctx.lineTo(cx + 0.8, cy - ry + 0.6);
    }
    ctx.stroke();
    ctx.restore();
  } else if (worried) {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - sep - rx * 0.85, cy - ry - 0.4);
    ctx.quadraticCurveTo(cx - sep, cy - ry - 3.0, cx - 1.2, cy - ry - 2.2);
    ctx.moveTo(cx + 1.2, cy - ry - 2.2);
    ctx.quadraticCurveTo(cx + sep, cy - ry - 3.0, cx + sep + rx * 0.85, cy - ry - 0.4);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Rick's authentic multi-spike periwinkle-blue starburst hair silhouette.
 */
function drawRickSpikyHair(ctx, cx, cy, scale = 1, baseColor = "#9adbf0", shadeColor = "#76c4e0") {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const pts = [
    [-11, 8],
    [-20, 6],
    [-14, -1],
    [-26, -6],
    [-15, -10],
    [-25, -20],
    [-12, -16],
    [-17, -29],
    [-5, -20],
    [-1, -33],
    [6, -21],
    [16, -29],
    [13, -17],
    [25, -20],
    [16, -9],
    [25, -4],
    [15, 2],
    [19, 8],
    [10, 7],
  ];

  const hairPath = new Path2D();
  hairPath.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    hairPath.lineTo(pts[i][0], pts[i][1]);
  }
  hairPath.closePath();

  fillShadeStroke(ctx, hairPath, baseColor, 2.0, (c) => {
    c.fillStyle = shadeColor;
    c.beginPath();
    c.ellipse(-10, 3, 18, 22, 0.25, 0, Math.PI * 2);
    c.fill();
  });

  ctx.restore();
}

/**
 * Show-accurate Rick & Morty Portal Gun (housing, black grip, red LED, 3 prongs, glowing fluid dome).
 */
function drawPortalGun(ctx, x, y, fluidColor = "#78f542", glowColor = "rgba(120,245,66,0.45)") {
  ctx.save();
  ctx.translate(x, y);

  const g = ctx.createRadialGradient(4, -5, 1, 4, -5, 9.5);
  g.addColorStop(0, glowColor);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(4, -5, 9.5, 0, Math.PI * 2);
  ctx.fill();

  // Grip
  ctx.fillStyle = "#1e293b";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(-2.5, 1, 4.2, 6.0, 1.2);
  ctx.fill();
  ctx.stroke();

  // Barrel housing
  ctx.fillStyle = "#e2e8f0";
  ctx.beginPath();
  ctx.roundRect(-4, -3.5, 13.5, 5.8, 1.8);
  ctx.fill();
  ctx.stroke();

  // Red C-137 LED display
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(-2.5, -2.0, 3.8, 2.5);
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(-1.8, -1.3, 2.4, 1.1);

  // Glowing portal-fluid dome
  ctx.fillStyle = fluidColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(4.2, -4.6, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(3.2, -5.8, 1.0, 0, Math.PI * 2);
  ctx.fill();

  // 3 front emitter prongs
  ctx.fillStyle = fluidColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.85;
  for (const [py, pw] of [
    [-3.1, 2.6],
    [-1.2, 3.0],
    [0.7, 2.6],
  ]) {
    ctx.fillRect(9.5, py, pw, 1.3);
    ctx.strokeRect(9.5, py, pw, 1.3);
  }

  ctx.restore();
}

// ============================================================================
// Main Character Dispatcher
// ============================================================================

export function drawCharacter(ctx, opts) {
  const {
    x,
    y,
    castKey,
    t,
    moving,
    facing = 1,
    working = false,
    stressed = false,
    selected = false,
    hovered = false,
    scale = 1,
    progress = null,
    isRunning = false,
  } = opts;

  const walkBob = moving ? Math.abs(Math.sin(t * 11)) * 4.2 : Math.sin(t * 2.4) * 0.75;
  const legSwing = moving ? Math.sin(t * 11) * 6.0 : 0;
  const armWork = working ? Math.sin(t * 15) * 4.0 : moving ? -legSwing * 0.65 : 0;
  const blink = Math.sin(t * 0.85 + ((x * 0.37) % 19)) > 0.972;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.44)";
  ctx.beginPath();
  ctx.ellipse(0, 2.5, 17, 6.8, 0, 0, Math.PI * 2);
  ctx.fill();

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
    ctx.save();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = selected ? 2.6 : 1.7;
    ctx.globalAlpha = selected ? 0.96 : hovered ? 0.82 : 0.45 + Math.sin(t * 4) * 0.2;
    ctx.beginPath();
    ctx.ellipse(0, 2.5, selected ? 23 : 19.5, selected ? 9.6 : 8.2, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (Number.isFinite(progress) && progress > 0) {
      ctx.globalAlpha = 0.96;
      ctx.strokeStyle = "#f7d154";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(
        0,
        2.5,
        24,
        10.2,
        0,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress)
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(0, -walkBob);
  ctx.scale(facing, 1);

  switch (castKey) {
    case "rick":
    case "tiny_rick":
    case "doofus_rick":
      drawRickVariant(ctx, castKey, t, legSwing, armWork, blink, working, stressed);
      break;
    case "morty":
      drawMorty(ctx, t, legSwing, armWork, blink, working, stressed);
      break;
    case "evil_morty":
      drawEvilMorty(ctx, t, legSwing, armWork, blink, working);
      break;
    case "summer":
      drawSummer(ctx, t, legSwing, armWork, blink, working);
      break;
    case "beth":
      drawSpaceBeth(ctx, t, legSwing, armWork, blink, working);
      break;
    case "jerry":
      drawJerry(ctx, t, legSwing, armWork, blink, working);
      break;
    case "pickle_rick":
      drawPickleRick(ctx, t, legSwing, armWork, blink, working);
      break;
    case "meeseeks":
      drawMeeseeks(ctx, t, legSwing, armWork, blink, working, stressed);
      break;
    case "butter_bot":
      drawButterBot(ctx, t, moving, working);
      break;
    case "poopy":
      drawPoopy(ctx, t, legSwing, armWork, blink, working);
      break;
    case "birdperson":
      drawBirdperson(ctx, t, legSwing, armWork, blink, working);
      break;
    case "squanchy":
      drawSquanchy(ctx, t, legSwing, armWork, blink, working);
      break;
    default:
      drawRickVariant(ctx, "rick", t, legSwing, armWork, blink, working, stressed);
  }

  ctx.restore();
  ctx.restore();
}

// ============================================================================
// 1. Rick C-137, Tiny Rick, and Doofus Rick
// ============================================================================

function drawRickVariant(ctx, variant, t, legSwing, armWork, blink, working, stressed) {
  const isTiny = variant === "tiny_rick";
  const isDoofus = variant === "doofus_rick";
  const skin = isTiny ? "#ebd9c8" : "#e3d9cf";
  const skinShade = isTiny ? "#d8c1ad" : "#cfc3b6";
  const shirtColor = isTiny ? "#e11d48" : isDoofus ? "#93c5fd" : "#7fd7de";
  const pantsColor = isTiny ? "#4b6b8f" : "#6e5a47";
  const coatColor = isDoofus ? "#e5e1d8" : "#f4f7fb";
  const coatShade = isDoofus ? "#cfc9bc" : "#d8e1ec";

  ctx.save();
  if (isTiny) ctx.scale(0.84, 0.84);

  const lx = -3.8 - legSwing * 0.65;
  const rx = 4.2 + legSwing * 0.65;

  drawLimb(ctx, -3.5, -20, lx, -2.5, 4.6, pantsColor);
  drawLimb(ctx, 3.5, -20, rx, -2.5, 4.6, pantsColor);

  if (isTiny) {
    drawShoe(ctx, lx, -1.2, 5.2, 2.5, "#dc2626", "#f8fafc");
    drawShoe(ctx, rx, -1.2, 5.2, 2.5, "#dc2626", "#f8fafc");
  } else {
    drawShoe(ctx, lx, -1.2, 5.2, 2.4, "#232a35", "#64748b");
    drawShoe(ctx, rx, -1.2, 5.2, 2.4, "#232a35", "#64748b");
  }

  // Flowing back tail of open lab coat behind legs
  ctx.fillStyle = coatShade;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-9.5, -39);
  ctx.lineTo(9.5, -39);
  ctx.lineTo(12.2, -13);
  ctx.lineTo(-12.2, -13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Back arm
  const backHandX = isTiny ? -16.5 : -14.5;
  const backHandY = isTiny ? -40 + Math.sin(t * 10) * 2.5 : -25 - armWork * 0.45;
  drawBentLimb(ctx, -8.5, -37, -13.5, -32, backHandX, backHandY, 4.6, coatColor);
  drawHand(ctx, backHandX, backHandY, 2.6, skin);

  // Inner shirt torso
  ctx.fillStyle = shirtColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-7.5, -40, 15, 22, 3.5);
  ctx.fill();
  ctx.stroke();

  // Belt with iconic gold/yellow buckle
  ctx.fillStyle = "#3f2e21";
  ctx.fillRect(-7.5, -22, 15, 3.8);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-7.5, -22, 15, 3.8);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(-2.4, -22.2, 4.8, 4.2);
  ctx.strokeRect(-2.4, -22.2, 4.8, 4.2);

  // Open White Lab Coat Panels + Notched Lapels + Pockets
  ctx.fillStyle = coatColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.moveTo(-9.5, -40);
  ctx.lineTo(-4.2, -40);
  ctx.lineTo(-3.2, -33);
  ctx.lineTo(-6.2, -31.5);
  ctx.lineTo(-4.5, -12.5);
  ctx.lineTo(-12.2, -13.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(4.2, -40);
  ctx.lineTo(9.5, -40);
  ctx.lineTo(12.2, -13.5);
  ctx.lineTo(4.5, -12.5);
  ctx.lineTo(6.2, -31.5);
  ctx.lineTo(3.2, -33);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 1.1;
  ctx.strokeRect(-10.2, -21, 4.2, 4.2);
  ctx.strokeRect(6.0, -21, 4.2, 4.2);

  // Skinny neck
  ctx.fillStyle = skinShade;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-2.8, -44.5, 5.6, 5.5, 2);
  ctx.fill();
  ctx.stroke();

  // Front arm (holding Portal Gun / Brownie Tray / Tiny Rick enthusiasm)
  const frontHandX = working ? 15.5 : isTiny ? 15.5 : 13.5;
  const frontHandY = working ? -30 + armWork * 0.55 : isTiny ? -39 - Math.sin(t * 10) * 2.5 : -25 + armWork * 0.4;
  drawBentLimb(ctx, 8.5, -37, 13, -32, frontHandX, frontHandY, 4.6, coatColor);
  drawHand(ctx, frontHandX, frontHandY, 2.7, skin);

  if (working && !isDoofus) {
    drawPortalGun(ctx, frontHandX + 2.5, frontHandY - 1.5);
  } else if (working && isDoofus) {
    // Doofus Rick's tray of ovenless brownies!
    ctx.save();
    ctx.translate(frontHandX + 5.5, frontHandY - 1);
    ctx.fillStyle = "#94a3b8";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 8.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#5c3317";
    ctx.fillRect(-4.5, -2.2, 4, 3.2);
    ctx.fillRect(0.5, -2.2, 4, 3.2);
    ctx.strokeRect(-4.5, -2.2, 4, 3.2);
    ctx.strokeRect(0.5, -2.2, 4, 3.2);
    ctx.restore();
  }

  // Spiky hair halo behind head (Rick & Tiny Rick)
  if (!isDoofus) {
    drawRickSpikyHair(ctx, -0.5, -53, 0.94, "#97def5", "#76c4e0");
  }

  // Left ear peeking out
  ctx.fillStyle = skin;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(-9.4, -52.5, 2.4, 3.4, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Tall narrow gaunt Rick skull using clean Path2D shading!
  const skull = new Path2D();
  skull.moveTo(-8.8, -59);
  skull.bezierCurveTo(-9.5, -67, 9.5, -67, 9.2, -58.5);
  skull.bezierCurveTo(9.4, -49, 7.6, -42.5, 1.0, -42.5);
  skull.bezierCurveTo(-6.8, -42.5, -9.2, -48.5, -8.8, -59);
  skull.closePath();

  fillShadeStroke(ctx, skull, skin, 1.9, (c) => {
    c.fillStyle = skinShade;
    c.beginPath();
    c.ellipse(-7.5, -50, 4.2, 13, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Doofus Rick's iconic rounded mushroom bowl-cut hair!
  if (isDoofus) {
    const bowl = new Path2D();
    bowl.moveTo(-11.4, -56.5);
    bowl.bezierCurveTo(-13.0, -70.5, 13.0, -70.5, 11.4, -56.5);
    bowl.quadraticCurveTo(0, -58.8, -11.4, -56.5);
    bowl.closePath();
    fillShadeStroke(ctx, bowl, "#97def5", 1.85, (c) => {
      c.fillStyle = "#76c4e0";
      c.fillRect(-13, -71, 6, 16);
      c.strokeStyle = "rgba(17,20,25,0.4)";
      c.lineWidth = 1.0;
      c.beginPath();
      c.moveTo(-5, -63.5);
      c.lineTo(-5.5, -57.8);
      c.moveTo(0, -64.5);
      c.lineTo(0, -57.8);
      c.moveTo(5, -63.5);
      c.lineTo(5.5, -57.8);
      c.stroke();
    });
  }

  // Eyes
  drawRMEyes(ctx, {
    cx: 1.4,
    cy: -53.8,
    sep: 4.1,
    rx: 3.7,
    ry: 3.8,
    pupilX: 0.7,
    pupilY: 0.2,
    pupilSize: 1.15,
    blink,
    lid: isTiny || isDoofus ? 0 : 0.34,
    lidColor: skin,
    bags: !isTiny && !isDoofus,
    angry: stressed,
  });

  // Rick's iconic curved thick pale-blue unibrow!
  ctx.fillStyle = "#8cd6ed";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  if (isTiny) {
    ctx.roundRect(-5.4, -60.6, 13.8, 3.0, 1.5);
  } else {
    ctx.moveTo(-5.8, -59.4);
    ctx.quadraticCurveTo(1.5, -61.2, 8.6, -59.2);
    ctx.quadraticCurveTo(8.8, -57.0, 1.5, -57.9);
    ctx.quadraticCurveTo(-5.6, -57.0, -5.8, -59.4);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();

  // Rick's distinctive long narrow curved nose!
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(1.6, -52.8);
  ctx.quadraticCurveTo(4.7, -50.2, 2.2, -49.0);
  ctx.stroke();

  // Mouth + Drool / Tiny Rick Grin / Doofus Buck Teeth
  if (isTiny) {
    const grin = new Path2D();
    grin.arc(1.5, -47.2, 4.6, 0.05 * Math.PI, 0.95 * Math.PI);
    grin.closePath();
    fillShadeStroke(ctx, grin, "#ffffff", 1.4);
  } else if (isDoofus) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.arc(1.5, -47.2, 4.1, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.0;
    ctx.fillRect(-0.6, -45.2, 2.1, 2.7);
    ctx.fillRect(1.5, -45.2, 2.1, 2.7);
    ctx.strokeRect(-0.6, -45.2, 2.1, 2.7);
    ctx.strokeRect(1.5, -45.2, 2.1, 2.7);
  } else {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-3.2, -46.2);
    ctx.quadraticCurveTo(1.5, -47.2, 5.6, -45.6);
    ctx.moveTo(-3.8, -47.2);
    ctx.lineTo(-3.2, -45.1);
    ctx.moveTo(5.9, -46.7);
    ctx.lineTo(5.6, -44.6);
    ctx.stroke();

    // Signature green drool puddle dribbling off lower lip
    ctx.fillStyle = "#88e642";
    ctx.strokeStyle = "#3f7d1c";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(0.2, -46.1);
    ctx.bezierCurveTo(0.0, -43.2, 2.0, -42.5, 2.8, -43.8);
    ctx.bezierCurveTo(3.5, -42.4, 5.2, -43.6, 4.2, -45.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

// ============================================================================
// 2. Morty Prime
// ============================================================================

function drawMorty(ctx, t, legSwing, armWork, blink, working, stressed) {
  const skin = "#f4ceb4";
  const skinShade = "#e3b699";

  ctx.save();
  ctx.scale(0.9, 0.9);

  const lx = -3.8 - legSwing * 0.55;
  const rx = 4.0 + legSwing * 0.55;

  drawLimb(ctx, -3.5, -16, lx, -2.5, 5.2, "#355e96");
  drawLimb(ctx, 3.5, -16, rx, -2.5, 5.2, "#355e96");
  drawShoe(ctx, lx, -1.2, 5.0, 2.5, "#f8fafc", "#94a3b8");
  drawShoe(ctx, rx, -1.2, 5.0, 2.5, "#f8fafc", "#94a3b8");

  // Back bare arm + yellow short sleeve
  drawBentLimb(ctx, -8.5, -31, -13, -25, -13.5, -19 - armWork * 0.45, 4.0, skin);
  drawLimb(ctx, -8.2, -32.5, -11.5, -28.5, 5.4, "#f7d44c");
  drawHand(ctx, -13.5, -19 - armWork * 0.45, 2.4, skin);

  // Yellow crew-neck t-shirt with clean Path2D shading
  const shirt = new Path2D();
  shirt.roundRect(-9.2, -34.5, 18.4, 20.5, 5.5);
  fillShadeStroke(ctx, shirt, "#f7d44c", 1.9, (c) => {
    c.fillStyle = "#e0b82e";
    c.fillRect(-10, -35, 4.5, 22);
  });

  // Crew neck collar curve
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0.5, -34.5, 4.2, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();

  // Front bare arm + yellow short sleeve
  const fhx = working ? 14.5 : 13;
  const fhy = working ? -24 + armWork * 0.6 : -19 + armWork * 0.45;
  drawBentLimb(ctx, 8.5, -31, 12.5, -26, fhx, fhy, 4.0, skin);
  drawLimb(ctx, 8.2, -32.5, 11.5, -28.5, 5.4, "#f7d44c");
  drawHand(ctx, fhx, fhy, 2.5, skin);

  // Short neck
  ctx.fillStyle = skinShade;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(-2.4, -37.5, 4.8, 3.8);
  ctx.strokeRect(-2.4, -37.5, 4.8, 3.8);

  // Left ear
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(-10.5, -45.5, 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Classic round/oval Morty head
  const head = new Path2D();
  head.ellipse(0, -46.5, 11.4, 11.0, 0, 0, Math.PI * 2);
  fillShadeStroke(ctx, head, skin, 1.9, (c) => {
    c.fillStyle = skinShade;
    c.beginPath();
    c.ellipse(-9, -45, 4.8, 12, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Iconic fluffy scalloped brown Morty hair helmet!
  const hair = new Path2D();
  hair.moveTo(-11.8, -47.5);
  hair.quadraticCurveTo(-13.8, -53.5, -10.2, -57.2);
  hair.quadraticCurveTo(-7.2, -62.0, -1.5, -60.5);
  hair.quadraticCurveTo(4.2, -62.2, 8.5, -58.2);
  hair.quadraticCurveTo(13.2, -55.0, 11.6, -48.5);
  hair.quadraticCurveTo(7.5, -52.2, 2.5, -52.0);
  hair.quadraticCurveTo(-4.0, -52.6, -11.8, -47.5);
  hair.closePath();
  fillShadeStroke(ctx, hair, "#8a5a32", 1.85, (c) => {
    c.fillStyle = "#6e4422";
    c.fillRect(-14, -63, 7, 16);
  });

  // Wide anxious Morty eyes
  drawRMEyes(ctx, {
    cx: 1.8,
    cy: -46.2,
    sep: 4.3,
    rx: 3.7,
    ry: 3.8,
    pupilX: 0.7,
    pupilY: 0.2,
    pupilSize: 1.12,
    blink,
    worried: working || stressed,
  });

  // Small round button nose
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.arc(2.5, -42.5, 1.5, -0.4 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();

  // Iconic Morty "aw jeez" anxious squiggle mouth!
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.55;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (working || stressed) {
    ctx.moveTo(-2.2, -39.4);
    ctx.quadraticCurveTo(0.2, -41.4, 2.0, -39.3);
    ctx.quadraticCurveTo(3.8, -41.4, 5.6, -39.3);
  } else {
    ctx.moveTo(-1.2, -39.8);
    ctx.quadraticCurveTo(1.8, -41.2, 4.4, -39.8);
  }
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// 3. President Morty (Evil Morty) — Navy Suit, Yellow Tie, Eyepatch & Gold Portal Gun!
// ============================================================================

function drawEvilMorty(ctx, t, legSwing, armWork, blink, working) {
  const skin = "#f4ceb4";
  const skinShade = "#e3b699";
  const suit = "#26334a"; // Deep slate-navy so it pops cleanly against dark Citadel floors!
  const suitShade = "#1b2436";
  const suitLapel = "#3c4f70";

  ctx.save();
  ctx.scale(0.92, 0.92);

  const lx = -3.8 - legSwing * 0.55;
  const rx = 4.0 + legSwing * 0.55;

  drawLimb(ctx, -3.5, -16, lx, -2.5, 5.0, suit);
  drawLimb(ctx, 3.5, -16, rx, -2.5, 5.0, suit);
  drawShoe(ctx, lx, -1.2, 5.0, 2.3, "#0f172a", "#475569");
  drawShoe(ctx, rx, -1.2, 5.0, 2.3, "#0f172a", "#475569");

  drawBentLimb(ctx, -8.5, -31.5, -12.5, -25, -13, -19 - armWork * 0.4, 4.8, suit);
  drawHand(ctx, -13, -19 - armWork * 0.4, 2.3, skin);

  // Tailored Presidential Suit Jacket
  const jacket = new Path2D();
  jacket.roundRect(-9.5, -34.5, 19, 21, 4);
  fillShadeStroke(ctx, jacket, suit, 1.9, (c) => {
    c.fillStyle = suitShade;
    c.fillRect(-10, -35, 5, 22);
  });

  // Crisp white shirt V-front & bright yellow presidential tie!
  ctx.fillStyle = "#f8fafc";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-3.6, -34.5);
  ctx.lineTo(4.4, -34.5);
  ctx.lineTo(0.6, -24.0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.moveTo(-0.7, -33.6);
  ctx.lineTo(1.7, -33.6);
  ctx.lineTo(2.4, -24.4);
  ctx.lineTo(0.5, -21.8);
  ctx.lineTo(-1.3, -24.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Suit lapels + gold presidential lapel pin
  ctx.strokeStyle = suitLapel;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-5.0, -34);
  ctx.lineTo(-1.2, -24.2);
  ctx.moveTo(5.6, -34);
  ctx.lineTo(2.0, -24.2);
  ctx.stroke();
  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.arc(5.5, -29.5, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Front arm holding Evil Morty's GOLD Portal Gun!
  const fhx = working ? 15 : 13;
  const fhy = working ? -25 + armWork * 0.45 : -19 + armWork * 0.4;
  drawBentLimb(ctx, 8.5, -31.5, 12.5, -26, fhx, fhy, 4.8, suit);
  drawHand(ctx, fhx, fhy, 2.4, skin);
  if (working) {
    drawPortalGun(ctx, fhx + 2.2, fhy - 1.5, "#facc15", "rgba(250, 204, 21, 0.52)");
  }

  // Head + ear
  ctx.fillStyle = skin;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(-10.5, -45.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const head = new Path2D();
  head.ellipse(0, -46.5, 11.4, 11.0, 0, 0, Math.PI * 2);
  fillShadeStroke(ctx, head, skin, 1.9, (c) => {
    c.fillStyle = skinShade;
    c.beginPath();
    c.ellipse(-9, -45, 4.8, 12, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Combed brown hair
  const hair = new Path2D();
  hair.moveTo(-11.8, -47.5);
  hair.quadraticCurveTo(-13.5, -54, -9.8, -57.5);
  hair.quadraticCurveTo(-4, -61.8, 2, -60.5);
  hair.quadraticCurveTo(9, -60, 11.8, -49);
  hair.quadraticCurveTo(6.5, -52.5, 0, -52.4);
  hair.quadraticCurveTo(-6, -52.8, -11.8, -47.5);
  hair.closePath();
  fillShadeStroke(ctx, hair, "#7a4e2a", 1.85);

  // Cold calculating left eye + canonical RIGHT eyepatch!
  drawRMEyes(ctx, {
    cx: 1.8,
    cy: -46.2,
    sep: 4.3,
    rx: 3.7,
    ry: 3.7,
    pupilX: 0.85,
    pupilY: 0.1,
    pupilSize: 1.08,
    blink,
    lid: 0.34,
    lidColor: skin,
    angry: true,
    eyePatch: true,
  });

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.arc(2.5, -42.5, 1.4, -0.4 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-1.8, -39.2);
  ctx.quadraticCurveTo(2.4, -38.8, 5.4, -40.8);
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// 4. Summer Smith — Elongated Oval Head, High Ginger Ponytail, Pink Tank, White Pants
// ============================================================================

function drawSummer(ctx, t, legSwing, armWork, blink, working) {
  const skin = "#f5d0b8";
  const skinShade = "#e3b79c";
  const hair = "#e06d24";
  const hairShade = "#bd5315";

  ctx.save();
  ctx.scale(0.96, 0.96);

  const lx = -3.4 - legSwing * 0.6;
  const rx = 3.6 + legSwing * 0.6;

  drawLimb(ctx, -3.2, -19, lx, -2.5, 4.4, "#eef2f6");
  drawLimb(ctx, 3.2, -19, rx, -2.5, 4.4, "#eef2f6");
  drawShoe(ctx, lx, -1.2, 4.8, 2.2, "#1f2937", null);
  drawShoe(ctx, rx, -1.2, 4.8, 2.2, "#1f2937", null);

  drawBentLimb(ctx, -7.2, -36, -12, -29, -12, -22 - armWork * 0.4, 3.5, skin);
  drawHand(ctx, -12, -22 - armWork * 0.4, 2.2, skin);

  // Fitted pink sleeveless tank top
  const tank = new Path2D();
  tank.moveTo(-6.2, -38.5);
  tank.lineTo(6.2, -38.5);
  tank.lineTo(8.0, -18.5);
  tank.lineTo(-8.0, -18.5);
  tank.closePath();
  fillShadeStroke(ctx, tank, "#f26da8", 1.85, (c) => {
    c.fillStyle = "#db4c8c";
    c.fillRect(-9, -39, 4.2, 22);
  });

  // Scoop neckline
  ctx.fillStyle = skin;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0.5, -38.5, 3.8, 0, Math.PI);
  ctx.fill();
  ctx.stroke();

  // Front bare arm + glowing smartphone
  const fhx = working ? 13.5 : 11.5;
  const fhy = working ? -29 + armWork * 0.35 : -22 + armWork * 0.4;
  drawBentLimb(ctx, 7.2, -36, 11.5, -31, fhx, fhy, 3.5, skin);
  drawHand(ctx, fhx, fhy, 2.2, skin);
  if (working) {
    ctx.save();
    ctx.translate(fhx + 2.2, fhy - 3.2);
    ctx.rotate(0.2);
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-2.6, -4.5, 5.2, 8.2, 1.2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#38d9f5";
    ctx.fillRect(-1.7, -3.4, 3.4, 5.8);
    ctx.restore();
  }

  // Slender neck
  ctx.fillStyle = skinShade;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(-2.2, -43, 4.4, 5);
  ctx.strokeRect(-2.2, -43, 4.4, 5);

  // Iconic bouncy high ginger ponytail
  const ponySway = Math.sin(t * 5) * 1.4;
  ctx.fillStyle = hair;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.85;
  ctx.beginPath();
  ctx.moveTo(-8.5, -56);
  ctx.bezierCurveTo(-19, -62 + ponySway, -24, -48 + ponySway, -15, -39 + ponySway);
  ctx.bezierCurveTo(-17, -45, -13, -51, -8, -51);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Scrunchie hair tie
  ctx.fillStyle = "#a21caf";
  ctx.beginPath();
  ctx.ellipse(-9.8, -54, 2.5, 3.2, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Elongated oval Smith-family head (Path2D clipped cleanly!)
  const head = new Path2D();
  head.ellipse(0.5, -52.5, 9.2, 12.2, 0, 0, Math.PI * 2);
  fillShadeStroke(ctx, head, skin, 1.9, (c) => {
    c.fillStyle = skinShade;
    c.beginPath();
    c.ellipse(-7, -51, 4.2, 13, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Swept ginger top hair & bangs
  const bangs = new Path2D();
  bangs.moveTo(-9.2, -53);
  bangs.bezierCurveTo(-10.5, -67.5, 10.5, -67.5, 10.0, -54.5);
  bangs.quadraticCurveTo(4.5, -59.5, -2.5, -58.2);
  bangs.quadraticCurveTo(-6.8, -57.2, -9.2, -53);
  bangs.closePath();
  fillShadeStroke(ctx, bangs, hair, 1.85, (c) => {
    c.strokeStyle = hairShade;
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(-5, -62.5);
    c.quadraticCurveTo(0, -64.5, 5.5, -61.5);
    c.stroke();
  });

  drawRMEyes(ctx, {
    cx: 2.0,
    cy: -52.8,
    sep: 3.9,
    rx: 3.4,
    ry: 3.6,
    pupilX: 0.7,
    pupilY: 0.2,
    pupilSize: 1.05,
    blink,
    lid: 0.24,
    lidColor: skin,
    lashes: true,
  });

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(2.4, -50.8);
  ctx.lineTo(4.8, -48.6);
  ctx.lineTo(2.4, -48.0);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-1.0, -45.2);
  ctx.quadraticCurveTo(2.4, -44.2, 5.2, -45.9);
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// 5. Space Beth — Choppy Blonde Bob, Crimson/Titanium Rebel Armor & Plasma Blaster
// ============================================================================

function drawSpaceBeth(ctx, t, legSwing, armWork, blink, working) {
  const skin = "#f4ceb4";
  const skinShade = "#dfb496";
  const armorDark = "#334155";
  const armorMetal = "#94a3b8";
  const armorRed = "#be123c";
  const blonde = "#f4d35e";
  const blondeShade = "#d4ad32";

  ctx.save();
  ctx.scale(0.98, 0.98);

  const lx = -3.8 - legSwing * 0.6;
  const rx = 4.0 + legSwing * 0.6;

  drawLimb(ctx, -3.5, -19, lx, -2.5, 4.8, armorDark);
  drawLimb(ctx, 3.5, -19, rx, -2.5, 4.8, armorDark);

  ctx.fillStyle = armorMetal;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(lx - 2.4, -12, 4.8, 3.6, 1.4);
  ctx.roundRect(rx - 2.4, -12, 4.8, 3.6, 1.4);
  ctx.fill();
  ctx.stroke();

  drawShoe(ctx, lx, -1.2, 5.4, 2.7, "#1e293b", "#64748b");
  drawShoe(ctx, rx, -1.2, 5.4, 2.7, "#1e293b", "#64748b");

  // Back blonde bob hair layer
  ctx.fillStyle = blondeShade;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.85;
  ctx.beginPath();
  ctx.moveTo(-11.5, -55);
  ctx.lineTo(-13.5, -40);
  ctx.lineTo(-6, -38.5);
  ctx.lineTo(8, -39.5);
  ctx.lineTo(12.5, -43);
  ctx.lineTo(10.5, -56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawBentLimb(ctx, -8.5, -36, -13.5, -30, -13.5, -22 - armWork * 0.4, 4.2, armorDark);
  drawHand(ctx, -13.5, -22 - armWork * 0.4, 2.4, "#1e293b");

  // Rebel tactical torso + crimson breastplate + utility belt
  ctx.fillStyle = armorDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.85;
  ctx.beginPath();
  ctx.moveTo(-8.5, -38);
  ctx.lineTo(8.5, -38);
  ctx.lineTo(7.4, -18.5);
  ctx.lineTo(-7.4, -18.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = armorRed;
  ctx.beginPath();
  ctx.moveTo(-7.8, -37.5);
  ctx.lineTo(7.8, -37.5);
  ctx.lineTo(6.2, -26.5);
  ctx.lineTo(0, -24.5);
  ctx.lineTo(-6.2, -26.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Metallic shoulder pauldrons
  ctx.fillStyle = armorMetal;
  ctx.beginPath();
  ctx.moveTo(-11.5, -38.5);
  ctx.lineTo(-6.0, -39.8);
  ctx.lineTo(-6.5, -33.5);
  ctx.lineTo(-12.2, -34.5);
  ctx.closePath();
  ctx.moveTo(11.5, -38.5);
  ctx.lineTo(6.0, -39.8);
  ctx.lineTo(6.5, -33.5);
  ctx.lineTo(12.2, -34.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Utility belt
  ctx.fillStyle = "#475569";
  ctx.fillRect(-7.8, -22, 15.6, 3.8);
  ctx.strokeRect(-7.8, -22, 15.6, 3.8);
  ctx.fillStyle = "#fb7185";
  ctx.fillRect(-2, -21.6, 4, 3);

  // Front armored arm + sleek sci-fi plasma pistol!
  const fhx = working ? 14.5 : 12.8;
  const fhy = working ? -29 + armWork * 0.4 : -22 + armWork * 0.4;
  drawBentLimb(ctx, 8.5, -36, 13, -31, fhx, fhy, 4.2, armorDark);
  drawHand(ctx, fhx, fhy, 2.4, "#1e293b");

  if (working) {
    ctx.save();
    ctx.translate(fhx + 1.5, fhy - 1.5);
    // Pistol grip
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(-2.0, 0.5, 3.6, 5.0, 1);
    ctx.fill();
    ctx.stroke();
    // Angular sci-fi barrel
    ctx.fillStyle = "#64748b";
    ctx.beginPath();
    ctx.moveTo(-3.2, -3.2);
    ctx.lineTo(9.5, -3.2);
    ctx.lineTo(11.2, -0.5);
    ctx.lineTo(9.5, 1.5);
    ctx.lineTo(-3.2, 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing crimson plasma rail stripe
    ctx.fillStyle = "#fb7185";
    ctx.fillRect(-1.0, -1.6, 9.2, 1.6);
    // Subtle muzzle plasma gleam
    const g = ctx.createRadialGradient(12, -0.8, 0.5, 12, -0.8, 5.5);
    g.addColorStop(0, "rgba(255, 228, 230, 0.95)");
    g.addColorStop(0.5, "rgba(251, 113, 133, 0.55)");
    g.addColorStop(1, "rgba(251, 113, 133, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(12, -0.8, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Neck
  ctx.fillStyle = skinShade;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(-2.3, -43, 4.6, 5);
  ctx.strokeRect(-2.3, -43, 4.6, 5);

  // Elongated Beth head
  const head = new Path2D();
  head.ellipse(0.5, -52.5, 9.4, 12.0, 0, 0, Math.PI * 2);
  fillShadeStroke(ctx, head, skin, 1.9, (c) => {
    c.fillStyle = skinShade;
    c.beginPath();
    c.ellipse(-7, -51, 4.0, 12.5, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Choppy asymmetrical rebel blonde bob & side-swept bangs
  const bob = new Path2D();
  bob.moveTo(-10.8, -42.5);
  bob.bezierCurveTo(-13.2, -55, -10.2, -67.5, 1.5, -66.5);
  bob.bezierCurveTo(10.8, -66.0, 12.5, -56, 10.6, -47);
  bob.lineTo(8.2, -53.5);
  bob.quadraticCurveTo(3.5, -58.5, -4.2, -56.5);
  bob.lineTo(-7.2, -48.0);
  bob.lineTo(-8.8, -41.5);
  bob.closePath();
  fillShadeStroke(ctx, bob, blonde, 1.85);

  drawRMEyes(ctx, {
    cx: 2.0,
    cy: -52.5,
    sep: 3.9,
    rx: 3.4,
    ry: 3.5,
    pupilX: 0.75,
    pupilY: 0.15,
    pupilSize: 1.05,
    blink,
    lid: 0.24,
    lidColor: skin,
    lashes: true,
    angry: working,
  });

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(2.4, -50.6);
  ctx.lineTo(4.7, -48.5);
  ctx.lineTo(2.3, -47.9);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-1.0, -45.2);
  ctx.quadraticCurveTo(2.5, -44.6, 5.4, -46.3);
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// 6. Jerry Smith — Long Oval Head, Olive Striped Polo, Receding Hairline, Nervous Vibe
// ============================================================================

function drawJerry(ctx, t, legSwing, armWork, blink, working) {
  const skin = "#f3cbb0";
  const skinShade = "#dfb295";
  const olive = "#556b43";
  const oliveDark = "#425433";
  const stripe = "#a3d95b";

  ctx.save();
  ctx.scale(0.98, 0.98);

  const lx = -3.8 - legSwing * 0.55;
  const rx = 4.0 + legSwing * 0.55;

  drawLimb(ctx, -3.6, -18, lx, -2.5, 5.0, "#665341");
  drawLimb(ctx, 3.6, -18, rx, -2.5, 5.0, "#665341");
  drawShoe(ctx, lx, -1.2, 5.1, 2.4, "#4a3728", null);
  drawShoe(ctx, rx, -1.2, 5.1, 2.4, "#4a3728", null);

  drawBentLimb(ctx, -8.5, -35, -13, -28, -12.5, -21 - armWork * 0.4, 4.0, skin);
  drawLimb(ctx, -8.2, -36.5, -11.5, -32.2, 5.4, olive);
  drawHand(ctx, -12.5, -21 - armWork * 0.4, 2.4, skin);

  // Olive polo torso with iconic pale-lime chest stripe (Path2D clipped cleanly!)
  const polo = new Path2D();
  polo.roundRect(-9.2, -38.5, 18.4, 22, 5);
  fillShadeStroke(ctx, polo, olive, 1.9, (c) => {
    c.fillStyle = stripe;
    c.fillRect(-10, -30.5, 20, 5.2);
    c.fillStyle = oliveDark;
    c.fillRect(-10, -39, 4.2, 24);
  });

  // Polo collar V
  ctx.fillStyle = oliveDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-4.2, -38.5);
  ctx.lineTo(0.5, -34.2);
  ctx.lineTo(5.0, -38.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const fhx = working ? 13.5 : 12.2;
  const fhy = working ? -27 + armWork * 0.45 : -21 + armWork * 0.4;
  drawBentLimb(ctx, 8.5, -35, 12.5, -29, fhx, fhy, 4.0, skin);
  drawLimb(ctx, 8.2, -36.5, 11.5, -32.2, 5.4, olive);
  drawHand(ctx, fhx, fhy, 2.4, skin);

  ctx.fillStyle = skinShade;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(-2.6, -43, 5.2, 5);
  ctx.strokeRect(-2.6, -43, 5.2, 5);

  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(-9.4, -52.5, 2.4, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const head = new Path2D();
  head.ellipse(0.4, -53, 9.2, 12.8, 0, 0, Math.PI * 2);
  fillShadeStroke(ctx, head, skin, 1.9, (c) => {
    c.fillStyle = skinShade;
    c.beginPath();
    c.ellipse(-7, -51, 4.0, 13, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Short brown side-parted hair with classic receding temples
  ctx.fillStyle = "#6e4e35";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.85;
  ctx.beginPath();
  ctx.moveTo(-9.0, -56.5);
  ctx.bezierCurveTo(-9.5, -68.2, 9.8, -68.2, 9.4, -56.8);
  ctx.quadraticCurveTo(6.2, -60.5, 2.0, -59.5);
  ctx.lineTo(0.8, -62.0);
  ctx.quadraticCurveTo(-4.8, -60.5, -9.0, -56.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawRMEyes(ctx, {
    cx: 1.8,
    cy: -53.2,
    sep: 3.9,
    rx: 3.4,
    ry: 3.5,
    pupilX: 0.7,
    pupilY: 0.2,
    pupilSize: 1.05,
    blink,
    worried: true,
  });

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(2.2, -51.0);
  ctx.lineTo(4.6, -48.6);
  ctx.lineTo(2.1, -48.0);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-1.8, -45.2);
  ctx.quadraticCurveTo(1.8, -43.5, 4.8, -45.4);
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// 7. Pickle Rick (Solenya Rat-Suit Exoskeleton Mode!)
// ============================================================================

function drawPickleRick(ctx, t, legSwing, armWork, blink, working) {
  const ratFur = "#7c6b5d";
  const bone = "#ebe5d5";
  const pickleMain = "#579e31";
  const pickleDark = "#3c7521";
  const pickleLight = "#7cc74a";

  const lx = -5.5 - legSwing * 0.6;
  const rx = 5.5 + legSwing * 0.6;
  drawBentLimb(ctx, -5, -14, -7.5, -8, lx, -2.5, 3.6, ratFur);
  drawBentLimb(ctx, 5, -14, 7.5, -8, rx, -2.5, 3.6, ratFur);

  ctx.fillStyle = bone;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.25;
  for (const kx of [-6.8, 6.8]) {
    ctx.beginPath();
    ctx.arc(kx, -8.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  drawShoe(ctx, lx, -1.2, 4.4, 2.1, "#9b8a7c", null);
  drawShoe(ctx, rx, -1.2, 4.4, 2.1, "#9b8a7c", null);

  drawBentLimb(ctx, -10.5, -31, -16, -26, -16.5, -19 - armWork * 0.55, 3.4, ratFur);
  ctx.fillStyle = bone;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-15.2, -25.8, 2.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Organic knobby Pickle body using clean Path2D shading!
  const pickle = new Path2D();
  pickle.moveTo(-9.5, -45);
  pickle.bezierCurveTo(-11.5, -55, 9.5, -56.5, 10.5, -44);
  pickle.bezierCurveTo(12.2, -33, 10.8, -22, 9.2, -15);
  pickle.bezierCurveTo(6.5, -9.5, -6.5, -9.5, -9.6, -15.5);
  pickle.bezierCurveTo(-11.5, -24, -12.0, -35, -9.5, -45);
  pickle.closePath();

  fillShadeStroke(ctx, pickle, pickleMain, 2.0, (c) => {
    c.fillStyle = pickleDark;
    c.beginPath();
    c.ellipse(-8.5, -32, 6.2, 24, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = pickleLight;
    c.beginPath();
    c.ellipse(6.8, -34, 3.0, 17, 0.08, 0, Math.PI * 2);
    c.fill();

    for (const [bx, by, br] of [
      [-6.5, -47, 1.8],
      [7.2, -45, 1.6],
      [-7.0, -25, 2.0],
      [6.5, -21, 1.9],
      [-2.0, -16, 1.7],
      [4.2, -31, 1.4],
    ]) {
      c.fillStyle = pickleDark;
      c.beginPath();
      c.arc(bx - 0.4, by + 0.5, br, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = pickleLight;
      c.beginPath();
      c.arc(bx, by, br * 0.72, 0, Math.PI * 2);
      c.fill();
    }
  });

  // Criss-crossed dark harness straps + silver screws
  ctx.strokeStyle = "#3f2e21";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-10.2, -27);
  ctx.lineTo(10.5, -22);
  ctx.moveTo(-10.4, -21);
  ctx.lineTo(10.0, -27);
  ctx.stroke();

  ctx.fillStyle = "#cbd5e1";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.0;
  for (const [sx, sy] of [
    [-9.5, -26.5],
    [9.5, -26.5],
    [-7.5, -16],
    [7.5, -16],
  ]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Front rat-mech arm + jury-rigged AA-Battery Laser Cannon
  const fhx = working ? 17.5 : 15.5;
  const fhy = working ? -28 + armWork * 0.55 : -20 + armWork * 0.5;
  drawBentLimb(ctx, 10.2, -30, 15.5, -26, fhx, fhy, 3.4, ratFur);
  ctx.fillStyle = bone;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(14.5, -26, 2.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (working) {
    ctx.save();
    ctx.translate(fhx + 2, fhy - 2);
    ctx.fillStyle = "#d97706";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-3, -3.5, 9, 4.8, 1.2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0.5, -3.5, 5.5, 4.8);
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(7.5, -1.1, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Fierce Rick Eyes + Blue Unibrow
  drawRMEyes(ctx, {
    cx: 1.0,
    cy: -41.0,
    sep: 4.1,
    rx: 3.6,
    ry: 3.6,
    pupilX: 0.7,
    pupilY: 0.2,
    pupilSize: 1.1,
    blink,
    lid: 0.28,
    lidColor: pickleMain,
    bloodshot: true,
    angry: true,
  });

  ctx.fillStyle = "#8cd6ed";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-6.2, -46.8);
  ctx.lineTo(1.2, -45.2);
  ctx.lineTo(8.2, -46.8);
  ctx.lineTo(7.8, -44.2);
  ctx.lineTo(1.2, -43.0);
  ctx.lineTo(-5.8, -44.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Snarling open Pickle Rick mouth with teeth!
  ctx.fillStyle = "#7f1d1d";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-4.8, -35.8, 11.4, 6.2, 2.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-3.8, -35.2, 9.4, 2.1);
  ctx.fillRect(-3.5, -31.6, 8.8, 1.5);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  for (const tx of [-1.2, 1.0, 3.2]) {
    ctx.beginPath();
    ctx.moveTo(tx, -35.2);
    ctx.lineTo(tx, -33.1);
    ctx.stroke();
  }
}

// ============================================================================
// 8. Mr. Meeseeks — Tall, Lanky Noodle-Limbed Sky-Blue Helper (Happy & Stressed!)
// ============================================================================

function drawMeeseeks(ctx, t, legSwing, armWork, blink, working, stressed) {
  const cyan = stressed ? "#4cc2df" : "#53d8f7";
  const cyanShade = stressed ? "#369fb9" : "#34b8db";

  const lx = -4.2 - legSwing * 0.7;
  const rx = 4.2 + legSwing * 0.7;
  drawBentLimb(ctx, -3.5, -20, -4.5, -11, lx, -2.2, 3.8, cyan);
  drawBentLimb(ctx, 3.5, -20, 4.5, -11, rx, -2.2, 3.8, cyan);
  drawShoe(ctx, lx, -1.2, 4.6, 2.0, cyan, null);
  drawShoe(ctx, rx, -1.2, 4.6, 2.0, cyan, null);

  const wave = working ? Math.sin(t * 17) * 5.0 : Math.sin(t * 5) * 2.0;
  const laX = -15.5;
  const laY = stressed ? -41 + Math.sin(t * 22) * 2 : -33 - wave * 0.6;
  const raX = 16.0;
  const raY = stressed ? -41 - Math.sin(t * 22) * 2 : -35 + wave * 0.7;

  drawBentLimb(ctx, -6.2, -36, -12, -33, laX, laY, 3.5, cyan);
  drawBentLimb(ctx, 6.2, -36, 12, -33, raX, raY, 3.5, cyan);
  drawHand(ctx, laX, laY, 2.3, cyan);
  drawHand(ctx, raX, raY, 2.3, cyan);

  // Tall narrow teardrop Meeseeks torso (clean Path2D shading!)
  const torso = new Path2D();
  torso.moveTo(-5.5, -39.5);
  torso.bezierCurveTo(-8.5, -35, -8.0, -19, -5.0, -18.5);
  torso.lineTo(5.0, -18.5);
  torso.bezierCurveTo(8.0, -19, 8.5, -35, 5.5, -39.5);
  torso.closePath();
  fillShadeStroke(ctx, torso, cyan, 1.9, (c) => {
    c.fillStyle = cyanShade;
    c.beginPath();
    c.ellipse(-6.5, -29, 4.2, 13, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Slender neck
  ctx.fillStyle = cyanShade;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.fillRect(-2.4, -44, 4.8, 5.5);
  ctx.strokeRect(-2.4, -44, 4.8, 5.5);

  // Iconic egg/oval sky-blue Meeseeks head (clean Path2D shading!)
  const head = new Path2D();
  head.ellipse(0, -53, 9.6, 11.4, 0, 0, Math.PI * 2);
  fillShadeStroke(ctx, head, cyan, 1.95, (c) => {
    c.fillStyle = cyanShade;
    c.beginPath();
    c.ellipse(-7.5, -52, 4.5, 12, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Iconic wispy curly orange-red tuft of hair on top
  ctx.save();
  ctx.lineCap = "round";
  const strands = stressed
    ? [
        [-2.5, -63.5, -7, -71, -9.5, -66],
        [-0.5, -64.2, -1, -74, 3.5, -70],
        [2.0, -63.8, 7, -72, 10, -65],
      ]
    : [
        [-2.2, -63.8, -5.5, -70.5, -2.5, -72.0],
        [0.0, -64.2, 1.5, -72.5, 4.5, -70.0],
        [2.4, -63.6, 6.2, -69.5, 5.0, -66.5],
      ];
  for (const [x1, y1, cx1, cy1, x2, y2] of strands) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx1, cy1, x2, y2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ctx.restore();

  drawRMEyes(ctx, {
    cx: 1.2,
    cy: -54.0,
    sep: 4.0,
    rx: 3.6,
    ry: 3.8,
    pupilX: 0.7,
    pupilY: 0.1,
    pupilSize: stressed ? 0.95 : 1.12,
    blink,
    bags: stressed,
    bloodshot: stressed,
    angry: stressed,
  });

  if (stressed) {
    ctx.strokeStyle = "#155e75";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-4, -60.5);
    ctx.quadraticCurveTo(1, -59.5, 5, -60.5);
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-4.5, -48.2, 10.5, 4.2, 1.8);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 0.85;
    for (const tx of [-1.5, 0.8, 3.1]) {
      ctx.beginPath();
      ctx.moveTo(tx, -48.2);
      ctx.lineTo(tx, -44.0);
      ctx.stroke();
    }

    ctx.fillStyle = "#e0f2fe";
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(-10.5, -57 + Math.sin(t * 10) * 1.6, 2.0, 3.2, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Huge ecstatic "CAN DO!" open Meeseeks smile (clean Path2D clip!)
    const mouth = new Path2D();
    mouth.arc(1.2, -48.8, 5.2, 0.02 * Math.PI, 0.98 * Math.PI);
    mouth.closePath();
    fillShadeStroke(ctx, mouth, "#be185d", 1.45, (c) => {
      c.fillStyle = "#ffffff";
      c.fillRect(-5, -49.2, 13, 2.3);
      c.fillStyle = "#f472b6";
      c.beginPath();
      c.ellipse(1.2, -44.2, 3.6, 2.2, 0, 0, Math.PI * 2);
      c.fill();
    });
  }
}

// ============================================================================
// 9. Birdperson — Tall Muscular Avian Warrior, Feathered Wings, Crest Mane & Medallion Harness
// ============================================================================

function drawBirdperson(ctx, t, legSwing, armWork, blink, working) {
  const wingBase = "#786c60";
  const wingDark = "#574d44";
  const bodySkin = "#c4ab93";
  const bodyShade = "#a68c74";
  const mane = "#cfd6df";
  const maneShade = "#9aa5b4";

  ctx.save();
  ctx.scale(1.03, 1.03);

  const flap = working ? Math.sin(t * 8) * 3.5 : Math.sin(t * 2.2) * 1.0;
  const drawWing = (dir) => {
    ctx.save();
    ctx.fillStyle = wingBase;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    ctx.moveTo(dir * 7, -37);
    ctx.quadraticCurveTo(dir * 21, -46 - flap, dir * 28, -36 - flap);
    ctx.lineTo(dir * 23, -31 - flap * 0.6);
    ctx.lineTo(dir * 26.5, -26 - flap * 0.4);
    ctx.lineTo(dir * 21, -22 - flap * 0.2);
    ctx.lineTo(dir * 23, -16);
    ctx.lineTo(dir * 16, -15);
    ctx.lineTo(dir * 9, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = wingDark;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(dir * 12, -33);
    ctx.lineTo(dir * 22, -32 - flap * 0.5);
    ctx.moveTo(dir * 12, -28);
    ctx.lineTo(dir * 20, -24 - flap * 0.2);
    ctx.stroke();
    ctx.restore();
  };
  drawWing(-1);
  drawWing(1);

  // Flowing silver-grey feathered warrior mane
  ctx.fillStyle = maneShade;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-11, -55);
  ctx.lineTo(-14, -37);
  ctx.lineTo(-8, -39);
  ctx.lineTo(8, -39);
  ctx.lineTo(13, -37);
  ctx.lineTo(10, -55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const lx = -4.2 - legSwing * 0.55;
  const rx = 4.4 + legSwing * 0.55;
  drawLimb(ctx, -4.0, -18, lx, -2.5, 5.2, "#4b5563");
  drawLimb(ctx, 4.0, -18, rx, -2.5, 5.2, "#4b5563");
  drawShoe(ctx, lx, -1.2, 5.2, 2.5, "#7c2d12", "#d97706");
  drawShoe(ctx, rx, -1.2, 5.2, 2.5, "#7c2d12", "#d97706");

  drawBentLimb(ctx, -9.5, -36, -14, -29, -13.5, -21 - armWork * 0.4, 4.6, bodySkin);
  drawLimb(ctx, -13.6, -24 - armWork * 0.3, -13.5, -21.5 - armWork * 0.4, 5.4, "#92400e", 1.8);
  drawHand(ctx, -13.5, -20.5 - armWork * 0.4, 2.4, bodySkin);

  // Broad muscular warrior torso (clean Path2D shading!)
  const torso = new Path2D();
  torso.moveTo(-10.5, -39);
  torso.lineTo(10.5, -39);
  torso.lineTo(8.2, -18.5);
  torso.lineTo(-8.2, -18.5);
  torso.closePath();
  fillShadeStroke(ctx, torso, bodySkin, 1.9, (c) => {
    c.fillStyle = bodyShade;
    c.fillRect(-11, -39, 5, 22);
  });

  // Crimson warrior belt & loincloth sash
  ctx.fillStyle = "#b91c1c";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.fillRect(-8.5, -21.5, 17, 4.2);
  ctx.strokeRect(-8.5, -21.5, 17, 4.2);
  ctx.beginPath();
  ctx.moveTo(-4.0, -17.3);
  ctx.lineTo(4.0, -17.3);
  ctx.lineTo(2.8, -9.5);
  ctx.lineTo(-2.8, -9.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Iconic brown leather X-bandolier harness + central gold medallion
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-9.2, -38);
  ctx.lineTo(7.5, -20.5);
  ctx.moveTo(9.2, -38);
  ctx.lineTo(-7.5, -20.5);
  ctx.stroke();
  ctx.strokeStyle = "#92400e";
  ctx.lineWidth = 2.8;
  ctx.stroke();

  ctx.fillStyle = "#f59e0b";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, -29.5, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(0, -29.5, 1.4, 0, Math.PI * 2);
  ctx.fill();

  const fhx = working ? 15 : 13.5;
  const fhy = working ? -28 + armWork * 0.45 : -21 + armWork * 0.4;
  drawBentLimb(ctx, 9.5, -36, 13.8, -30, fhx, fhy, 4.6, bodySkin);
  drawHand(ctx, fhx, fhy, 2.4, bodySkin);

  // Stoic head
  const head = new Path2D();
  head.ellipse(0.5, -51.5, 9.8, 11.2, 0, 0, Math.PI * 2);
  fillShadeStroke(ctx, head, bodySkin, 1.9);

  // Iconic Birdperson swept-back silver feathered crest
  ctx.fillStyle = mane;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-10.2, -52);
  ctx.lineTo(-15.5, -62);
  ctx.lineTo(-7.5, -59.5);
  ctx.lineTo(-6.5, -66.5);
  ctx.lineTo(0.5, -61.5);
  ctx.lineTo(7.5, -66.5);
  ctx.lineTo(8.5, -59.5);
  ctx.lineTo(14.5, -61.5);
  ctx.lineTo(10.0, -52.5);
  ctx.quadraticCurveTo(4.5, -57.2, 0.5, -55.2);
  ctx.quadraticCurveTo(-4.5, -57.2, -10.2, -52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawRMEyes(ctx, {
    cx: 1.5,
    cy: -52.5,
    sep: 4.1,
    rx: 3.3,
    ry: 3.0,
    pupilX: 0.7,
    pupilY: 0.1,
    pupilSize: 1.0,
    blink,
    lid: 0.34,
    lidColor: bodySkin,
    angry: true,
  });

  // Curved aquiline golden-yellow eagle beak
  ctx.fillStyle = "#eab308";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.55;
  ctx.beginPath();
  ctx.moveTo(-1.0, -50.2);
  ctx.quadraticCurveTo(7.2, -50.5, 9.2, -45.5);
  ctx.quadraticCurveTo(5.5, -45.2, 2.8, -46.2);
  ctx.lineTo(-1.0, -46.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ca8a04";
  ctx.beginPath();
  ctx.moveTo(-0.5, -46.8);
  ctx.lineTo(5.2, -46.0);
  ctx.lineTo(1.2, -44.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// 10. Mr. Poopybutthole — Thin Yellow Pill Body, Tall Top Hat, Blue Shirt, Teal Pants & Cane!
// ============================================================================

function drawPoopy(ctx, t, legSwing, armWork, blink, working) {
  const yellow = "#fde047";
  const yellowShade = "#eab308";
  const shirt = "#38bdf8";
  const pants = "#0e7490";

  const lx = -3.0 - legSwing * 0.5;
  const rx = 3.2 + legSwing * 0.5;

  drawLimb(ctx, -2.8, -16, lx, -2.2, 3.8, pants);
  drawLimb(ctx, 2.8, -16, rx, -2.2, 3.8, pants);
  drawShoe(ctx, lx, -1.1, 4.2, 2.0, "#1e293b", null);
  drawShoe(ctx, rx, -1.1, 4.2, 2.0, "#1e293b", null);

  drawBentLimb(ctx, -6.5, -29, -11, -24, -10.5, -18 - armWork * 0.4, 3.0, yellow);
  drawLimb(ctx, -6.2, -30, -9.2, -27, 4.2, shirt);
  drawHand(ctx, -10.5, -18 - armWork * 0.4, 2.0, yellow);

  ctx.fillStyle = shirt;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.85;
  ctx.beginPath();
  ctx.roundRect(-6.8, -32.5, 13.6, 17.5, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#e0f2fe";
  ctx.beginPath();
  ctx.arc(1.0, -27.5, 1.0, 0, Math.PI * 2);
  ctx.arc(1.0, -22.5, 1.0, 0, Math.PI * 2);
  ctx.fill();

  const fhx = working ? 12.0 : 10.5;
  const fhy = working ? -23 + armWork * 0.4 : -19 + armWork * 0.35;
  drawBentLimb(ctx, 6.5, -29, 10, -25, fhx, fhy, 3.0, yellow);
  drawLimb(ctx, 6.2, -30, 9.2, -27, 4.2, shirt);

  // Classic wooden walking cane
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(fhx + 2.5, -1.0);
  ctx.lineTo(fhx + 1.0, fhy - 2);
  ctx.arc(fhx - 1.2, fhy - 2, 2.4, 0, Math.PI, true);
  ctx.stroke();
  ctx.strokeStyle = "#92400e";
  ctx.lineWidth = 2.0;
  ctx.stroke();
  ctx.restore();

  drawHand(ctx, fhx, fhy, 2.0, yellow);

  // Elongated pill-shaped bright yellow head (clean Path2D shading!)
  const head = new Path2D();
  head.roundRect(-7.0, -53, 14.0, 22.5, 7.0);
  fillShadeStroke(ctx, head, yellow, 1.9, (c) => {
    c.fillStyle = yellowShade;
    c.fillRect(-8, -54, 3.4, 25);
  });

  // Tall iconic black Stovepipe Top Hat
  ctx.fillStyle = "#181d26";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-7.2, -52);
  ctx.lineTo(-8.2, -68.5);
  ctx.lineTo(8.2, -68.5);
  ctx.lineTo(7.2, -52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#334155";
  ctx.fillRect(-7.4, -56.5, 14.8, 3.2);
  ctx.fillStyle = "#181d26";
  ctx.beginPath();
  ctx.ellipse(0, -52.2, 11.8, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawRMEyes(ctx, {
    cx: 1.0,
    cy: -44.2,
    sep: 3.1,
    rx: 3.0,
    ry: 3.2,
    pupilX: 0.6,
    pupilY: 0.1,
    pupilSize: 0.96,
    blink: false,
  });

  const mouth = new Path2D();
  mouth.arc(1.2, -37.8, 3.8, 0.05 * Math.PI, 0.95 * Math.PI);
  mouth.closePath();
  fillShadeStroke(ctx, mouth, "#9f1239", 1.35, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(-2.4, -38.1, 7.2, 1.6);
  });
}

// ============================================================================
// 11. Squanchy — Hunched Scruffy Golden-Ochre Cat, Notched Ears, Muzzle, Whiskers & Wristband!
// ============================================================================

function drawSquanchy(ctx, t, legSwing, armWork, blink, working) {
  const fur = "#e5a928";
  const furDark = "#b87e14";
  const muzzle = "#f7dc8d";

  ctx.save();
  ctx.scale(0.92, 0.92);

  const tailWag = Math.sin(t * 6) * 4;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-7, -15);
  ctx.bezierCurveTo(-18, -14, -22, -25 + tailWag, -16, -32 + tailWag);
  ctx.stroke();
  ctx.strokeStyle = fur;
  ctx.lineWidth = 3.6;
  ctx.stroke();
  ctx.restore();

  const lx = -4.2 - legSwing * 0.6;
  const rx = 4.4 + legSwing * 0.6;
  drawLimb(ctx, -4, -14, lx, -2.5, 4.6, fur);
  drawLimb(ctx, 4, -14, rx, -2.5, 4.6, fur);
  drawShoe(ctx, lx, -1.2, 4.6, 2.2, furDark, null);
  drawShoe(ctx, rx, -1.2, 4.6, 2.2, furDark, null);

  drawBentLimb(ctx, -8.5, -29, -13.5, -24, -13, -17 - armWork * 0.5, 4.0, fur);
  drawHand(ctx, -13, -17 - armWork * 0.5, 2.4, fur);

  ctx.fillStyle = fur;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-9.5, -31.5);
  ctx.quadraticCurveTo(-12.5, -23, -9.0, -13.5);
  ctx.lineTo(9.0, -13.5);
  ctx.quadraticCurveTo(12.2, -23, 9.5, -31.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = muzzle;
  ctx.beginPath();
  ctx.ellipse(0.8, -22, 5.2, 6.8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#3f6212";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.fillRect(-9.2, -16.5, 18.4, 3.6);
  ctx.strokeRect(-9.2, -16.5, 18.4, 3.6);

  const fhx = working ? 15.5 : 13.5;
  const fhy = working ? -25 + armWork * 0.6 : -18 + armWork * 0.5;
  drawBentLimb(ctx, 8.5, -29, 13, -24, fhx, fhy, 4.0, fur);
  // Signature spiky green/tooth wristband
  ctx.fillStyle = "#84cc16";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(fhx - 2.2, fhy - 1.5, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fef9c3";
  ctx.beginPath();
  ctx.moveTo(fhx - 2.5, fhy - 4.5);
  ctx.lineTo(fhx - 1.2, fhy - 7.0);
  ctx.lineTo(fhx + 0.2, fhy - 4.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawHand(ctx, fhx, fhy, 2.4, fur);

  // Scruffy cat head with notched ear & cheek tufts
  ctx.fillStyle = fur;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-10.5, -45);
  ctx.lineTo(-14.5, -59.5);
  ctx.lineTo(-9.2, -55.0);
  ctx.lineTo(-7.2, -57.2);
  ctx.lineTo(-3.5, -51.2);
  ctx.lineTo(-1.0, -54.8);
  ctx.lineTo(1.5, -51.5);
  ctx.lineTo(4.0, -54.2);
  ctx.lineTo(13.5, -59.0);
  ctx.lineTo(11.0, -45.5);
  ctx.lineTo(14.0, -42.0);
  ctx.lineTo(10.8, -39.5);
  ctx.lineTo(12.2, -36.0);
  ctx.quadraticCurveTo(0, -30.5, -11.5, -36.0);
  ctx.lineTo(-13.8, -39.5);
  ctx.lineTo(-10.8, -42.0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f472b6";
  ctx.beginPath();
  ctx.moveTo(-10.2, -48.5);
  ctx.lineTo(-12.2, -55.0);
  ctx.lineTo(-6.8, -50.8);
  ctx.closePath();
  ctx.moveTo(9.8, -48.5);
  ctx.lineTo(11.6, -55.0);
  ctx.lineTo(6.6, -50.8);
  ctx.closePath();
  ctx.fill();

  drawRMEyes(ctx, {
    cx: 1.0,
    cy: -44.2,
    sep: 4.5,
    rx: 4.1,
    ry: 4.2,
    pupilX: 0.7,
    pupilY: 0.1,
    pupilSize: 1.0,
    blink,
    sclera: "#fef9c3",
    bloodshot: true,
    angry: working,
  });

  ctx.fillStyle = muzzle;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(1.2, -37.2, 6.2, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fb7185";
  ctx.beginPath();
  ctx.moveTo(-0.8, -39.5);
  ctx.lineTo(3.4, -39.5);
  ctx.lineTo(1.3, -37.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(-3.2, -36.2);
  ctx.quadraticCurveTo(1.2, -33.2, 5.6, -36.2);
  ctx.lineTo(4.2, -33.8);
  ctx.lineTo(-1.8, -33.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(-4.8, -38.0);
  ctx.lineTo(-11.5, -39.2);
  ctx.moveTo(-4.8, -36.2);
  ctx.lineTo(-11.0, -35.4);
  ctx.moveTo(7.0, -38.0);
  ctx.lineTo(13.5, -39.4);
  ctx.moveTo(7.0, -36.2);
  ctx.lineTo(13.0, -35.5);
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// 12. Butter Bot — Show-Accurate Angular Brushed-Aluminum Kitchen Robot + Butter Saucer!
// ============================================================================

function drawButterBot(ctx, t, moving, working) {
  const metal = "#cfd8e3";
  const metalDark = "#8a99ad";
  const treadDark = "#1f2937";

  ctx.fillStyle = treadDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.85;
  ctx.beginPath();
  ctx.roundRect(-14.5, -10.5, 29, 10.5, 5.2);
  ctx.fill();
  ctx.stroke();

  const shift = moving ? (t * 28) % 6 : 0;
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 1.4;
  for (let tx = -11 + (shift % 4); tx <= 11; tx += 4.4) {
    ctx.beginPath();
    ctx.moveTo(tx, -10.2);
    ctx.lineTo(tx, -8.5);
    ctx.moveTo(tx, -2.0);
    ctx.lineTo(tx, -0.3);
    ctx.stroke();
  }
  ctx.fillStyle = "#94a3b8";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  for (const wx of [-8.5, 0, 8.5]) {
    ctx.beginPath();
    ctx.arc(wx, -5.2, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Angular trapezoidal brushed-aluminum lower chassis (clean Path2D shading!)
  const chassis = new Path2D();
  chassis.moveTo(-9.5, -10.5);
  chassis.lineTo(-7.2, -24.5);
  chassis.lineTo(7.2, -24.5);
  chassis.lineTo(9.5, -10.5);
  chassis.closePath();
  fillShadeStroke(ctx, chassis, metal, 1.8, (c) => {
    c.fillStyle = metalDark;
    c.fillRect(-10, -25, 5.5, 16);
  });

  ctx.fillStyle = "#475569";
  ctx.beginPath();
  ctx.arc(-4.5, -13.5, 1.0, 0, Math.PI * 2);
  ctx.arc(4.5, -13.5, 1.0, 0, Math.PI * 2);
  ctx.fill();

  const lift = working ? Math.sin(t * 10) * 2.5 : 0;
  drawBentLimb(ctx, -7.5, -19, -13.5, -17, -14.5, -13.5 - lift, 2.3, metalDark, 2.0);
  drawBentLimb(ctx, 7.5, -19, 13.5, -17, 15.0, -14.5 + lift, 2.3, metalDark, 2.0);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-14.5, -13.5 - lift);
  ctx.lineTo(-17.5, -15.5 - lift);
  ctx.moveTo(-14.5, -13.5 - lift);
  ctx.lineTo(-17.0, -11.5 - lift);
  ctx.stroke();

  // Iconic stick of butter on a white saucer!
  ctx.save();
  ctx.translate(17.5, -15.5 + lift);
  ctx.fillStyle = "#f8fafc";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 2.2, 6.2, 2.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fef08a";
  ctx.fillRect(-3.6, -1.8, 7.2, 3.6);
  ctx.strokeRect(-3.6, -1.8, 7.2, 3.6);
  ctx.restore();

  // Segmented telescoping neck piston
  ctx.fillStyle = "#475569";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(-2.4, -31.5, 4.8, 7.2);
  ctx.strokeRect(-2.4, -31.5, 4.8, 7.2);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-2.0, -28.0);
  ctx.lineTo(2.0, -28.0);
  ctx.stroke();

  // Wide flat rectangular camera-bar head (clean Path2D shading!)
  const tilt = working ? -0.05 : 0.08;
  ctx.save();
  ctx.translate(0, -35.5);
  ctx.rotate(tilt);

  const headBox = new Path2D();
  headBox.roundRect(-12.5, -5.8, 25, 11.4, 2.8);
  fillShadeStroke(ctx, headBox, "#e2e8f0", 1.85, (c) => {
    c.fillStyle = "#b8c4d4";
    c.fillRect(-13, 1.5, 26, 5);
  });

  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.roundRect(-10.0, -4.0, 20.0, 7.8, 1.8);
  ctx.fill();

  ctx.fillStyle = "#0ea5e9";
  ctx.strokeStyle = "#082f49";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-3.2, -0.1, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#e0f2fe";
  ctx.beginPath();
  ctx.arc(-4.2, -1.2, 1.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#38bdf8";
  ctx.beginPath();
  ctx.arc(5.5, -0.1, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(4.9, -0.7, 0.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ============================================================================
// Portrait Avatar Renderer (for Roster rows, Portal Scanner & Cast Gallery!)
// ============================================================================

const avatarCache = new Map();
const MAX_AVATAR_CACHE = 128;

export function getCharacterAvatarUrl(castKey, opts = {}) {
  const cast = CAST_BY_KEY.get(castKey) || CAST[0];
  const resolvedKey = cast.key;
  const stressed = Boolean(opts.stressed);
  const working = opts.working !== false;
  const rawSize = Number(opts.size);
  const size = Number.isFinite(rawSize)
    ? Math.max(16, Math.min(256, Math.round(rawSize)))
    : 64;
  const cacheKey = `${resolvedKey}:${size}:${working ? 1 : 0}:${stressed ? 1 : 0}`;
  if (avatarCache.has(cacheKey)) return avatarCache.get(cacheKey);
  if (typeof document === "undefined") return "";

  const dpr = 2;
  const canvas = document.createElement("canvas");
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.scale(dpr, dpr);

  const bg = ctx.createRadialGradient(size * 0.5, size * 0.4, 2, size * 0.5, size * 0.5, size * 0.58);
  bg.addColorStop(0, "rgba(28, 42, 60, 0.95)");
  bg.addColorStop(1, "rgba(10, 15, 24, 0.98)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = cast.accent || "#78f542";
  ctx.beginPath();
  ctx.arc(size / 2, size * 0.46, size * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const framing = {
    butter_bot: { scale: size / 44, yOffset: size * 1.06 },
    pickle_rick: { scale: size / 50, yOffset: size * 1.18 },
    poopy: { scale: size / 62, yOffset: size * 1.16 },
    squanchy: { scale: size / 56, yOffset: size * 1.16 },
    meeseeks: { scale: size / 62, yOffset: size * 1.24 },
  }[resolvedKey] || { scale: size / 58, yOffset: size * 1.22 };

  drawCharacter(ctx, {
    x: size * 0.5,
    y: framing.yOffset,
    castKey: resolvedKey,
    t: 0.4,
    moving: false,
    facing: 1,
    working,
    stressed,
    selected: false,
    hovered: false,
    scale: framing.scale,
    isRunning: false,
  });

  const url = canvas.toDataURL("image/png");
  if (avatarCache.size >= MAX_AVATAR_CACHE) {
    avatarCache.delete(avatarCache.keys().next().value);
  }
  avatarCache.set(cacheKey, url);
  return url;
}

// ============================================================================
// Iconic Rick & Morty World Props
// ============================================================================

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

export function drawSpaceCruiser(ctx, x, y, t, powered = true) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
  ctx.beginPath();
  ctx.ellipse(0, 18, 62, 23, 0, 0, Math.PI * 2);
  ctx.fill();

  const hover = powered ? Math.sin(t * 2.5) * 2.8 : 0;
  ctx.translate(0, hover);

  if (powered) {
    ctx.save();
    const beam = ctx.createLinearGradient(44, 0, 108, 0);
    beam.addColorStop(0, "rgba(254, 240, 138, 0.34)");
    beam.addColorStop(1, "rgba(254, 240, 138, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(44, -14);
    ctx.lineTo(106, -34);
    ctx.lineTo(106, 36);
    ctx.lineTo(44, 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    for (const ty of [-9, 9]) {
      const thr = ctx.createRadialGradient(-52, ty, 2, -58, ty, 20);
      thr.addColorStop(0, "rgba(232, 255, 148, 0.95)");
      thr.addColorStop(0.45, "rgba(120, 245, 66, 0.72)");
      thr.addColorStop(1, "rgba(120, 245, 66, 0)");
      ctx.fillStyle = thr;
      ctx.beginPath();
      ctx.arc(-56, ty, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = "#475569";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  for (const ty of [-12, 6]) {
    ctx.beginPath();
    ctx.roundRect(-56, ty, 14, 7.5, 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = "#64748b";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.ellipse(0, 3, 56, 27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.beginPath();
  ctx.ellipse(0, -1, 45, 20.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(-43, -1);
  ctx.lineTo(-22, -1);
  ctx.moveTo(22, -1);
  ctx.lineTo(43, -1);
  ctx.moveTo(0, -21);
  ctx.lineTo(0, 19);
  ctx.stroke();

  ctx.fillStyle = "#cbd5e1";
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 49, 2 + Math.sin(a) * 23, 1.35, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const [hy, ang] of [
    [-12, -0.22],
    [13, 0.22],
  ]) {
    ctx.save();
    ctx.translate(41, hy);
    ctx.rotate(ang);
    ctx.fillStyle = "#7c8a9b";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-8, -6.5, 13, 13, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = powered ? "#fef08a" : "#cbd5e1";
    ctx.beginPath();
    ctx.ellipse(5, 0, 3.8, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = "#5c2d16";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-13, -12, 9, 10, 3);
  ctx.roundRect(-13, 1, 9, 10, 3);
  ctx.fill();
  ctx.stroke();

  const domeGrad = ctx.createRadialGradient(-5, -13, 2, 0, -5, 28);
  domeGrad.addColorStop(0, "rgba(224, 242, 254, 0.72)");
  domeGrad.addColorStop(0.55, "rgba(56, 189, 248, 0.48)");
  domeGrad.addColorStop(1, "rgba(3, 105, 161, 0.62)");
  ctx.fillStyle = domeGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.ellipse(0, -4, 25, 15.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.beginPath();
  ctx.ellipse(-7, -11, 8.5, 3.2, -0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(9, -12, 3.0, 1.5, 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawMeeseeksBox(ctx, x, y, t, activeCount = 0) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  ctx.beginPath();
  ctx.ellipse(0, 15, 21, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (activeCount > 0) {
    const g = ctx.createRadialGradient(0, -4, 4, 0, -4, 38);
    g.addColorStop(0, "rgba(56, 217, 245, 0.62)");
    g.addColorStop(1, "rgba(56, 217, 245, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -4, 38, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = "round";

  ctx.fillStyle = "#0b7ea8";
  ctx.beginPath();
  ctx.moveTo(-17, -11);
  ctx.lineTo(0, -2);
  ctx.lineTo(0, 15);
  ctx.lineTo(-17, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#18a9d6";
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(17, -11);
  ctx.lineTo(17, 6);
  ctx.lineTo(0, 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#4ae1fa";
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(17, -11);
  ctx.lineTo(0, -2);
  ctx.lineTo(-17, -11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#084d6b";
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-13, -5.5);
  ctx.lineTo(-3.5, -0.5);
  ctx.lineTo(-3.5, 10);
  ctx.moveTo(13, -5.5);
  ctx.lineTo(3.5, -0.5);
  ctx.lineTo(3.5, 10);
  ctx.stroke();

  const pulse = activeCount > 0 ? Math.sin(t * 7) * 1.1 : 0;
  ctx.fillStyle = "#0e5a78";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, -11, 8.2, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fef3a3";
  ctx.beginPath();
  ctx.ellipse(0, -12.6 + pulse * 0.35, 6.4, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(-2, -13.6 + pulse * 0.35, 2.0, 1.0, -0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawPlumbus(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = "#1e293b";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 7, 13, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f4a4be";
  ctx.beginPath();
  ctx.ellipse(0, -2, 8.8, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#db7295";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-7, -2);
  ctx.quadraticCurveTo(0, 0.5, 7, -2);
  ctx.stroke();

  ctx.fillStyle = "#f8b4cb";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-3.2, -6);
  ctx.quadraticCurveTo(-4.2, -16, -0.5, -18.5);
  ctx.quadraticCurveTo(4.0, -16.5, 3.2, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ec6ea0";
  ctx.beginPath();
  ctx.ellipse(-7.8, -11.5, 3.6, 2.4, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(7.5, -11.0, 3.0, 2.2, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}
