/**
 * Rick & Morty Character Cast, Custom Cartoon Canvas 2D Sprites, Portals & Props.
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
    return CAST[0]; // Rick C-137 for this orchestrator chat!
  }
  const idx = (hashString(agent.id) % (CAST.length - 1)) + 1;
  return CAST[idx];
}

const INK = "#0a0e14";

function drawSpikyRickHair(ctx, cx, cy, scale, hairColor = "#8ee3f5") {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.beginPath();
  const spikes = [
    [-16, 4],
    [-23, -3],
    [-15, -7],
    [-22, -16],
    [-11, -14],
    [-13, -25],
    [-3, -18],
    [2, -28],
    [8, -17],
    [17, -24],
    [13, -12],
    [23, -12],
    [16, -4],
    [22, 3],
    [14, 5],
  ];
  ctx.moveTo(spikes[0][0], spikes[0][1]);
  for (let i = 1; i < spikes.length; i++) {
    ctx.lineTo(spikes[i][0], spikes[i][1]);
  }
  ctx.closePath();
  ctx.fillStyle = hairColor;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

function drawEyes(ctx, cx, cy, eyeSep, radius, pupilShiftX, blink, angry = false, eyePatch = false) {
  const h = blink ? 0.8 : radius;
  // Left eye
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(cx - eyeSep, cy, radius, h, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Right eye or eyepatch
  if (eyePatch) {
    ctx.fillStyle = "#161b26";
    ctx.beginPath();
    ctx.ellipse(cx + eyeSep, cy, radius + 1, radius + 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + eyeSep + radius, cy - 1);
    ctx.lineTo(cx + 12, cy - 5);
    ctx.moveTo(cx + eyeSep - radius, cy - 2);
    ctx.lineTo(cx - 12, cy - 7);
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(cx + eyeSep, cy, radius, h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (!blink) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx - eyeSep + pupilShiftX, cy + 0.3, 1.35, 0, Math.PI * 2);
    ctx.fill();
    if (!eyePatch) {
      ctx.beginPath();
      ctx.arc(cx + eyeSep + pupilShiftX, cy + 0.3, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (angry) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - eyeSep - 3, cy - radius - 2);
    ctx.lineTo(cx - 1, cy - radius + 1);
    ctx.moveTo(cx + eyeSep + 3, cy - radius - 2);
    ctx.lineTo(cx + 1, cy - radius + 1);
    ctx.stroke();
  }
}

/**
 * Draw an expressive Rick & Morty character centered at (x, y) (feet anchor).
 */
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
    progress = null, // 0..1 optional step progress ring
    isRunning = false,
  } = opts;

  const walkBob = moving ? Math.abs(Math.sin(t * 11)) * 4.5 : Math.sin(t * 2.5) * 0.8;
  const legSwing = moving ? Math.sin(t * 11) * 5.5 : 0;
  const armWork = working ? Math.sin(t * 16) * 4.5 : moving ? -legSwing * 0.6 : 0;
  const blink = Math.sin(t * 0.9 + (x % 17)) > 0.965;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  ctx.beginPath();
  ctx.ellipse(0, 2, 16, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Active aura or selection ring on ground
  if (selected || hovered || isRunning) {
    const ringColor = selected
      ? "#78f542"
      : hovered
        ? "#f7d154"
        : castKey === "meeseeks"
          ? "#38d9f5"
          : "#39d353";
    ctx.save();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = selected ? 2.6 : 1.7;
    ctx.globalAlpha = selected ? 0.95 : hovered ? 0.8 : 0.45 + Math.sin(t * 4) * 0.2;
    ctx.beginPath();
    ctx.ellipse(0, 2, selected ? 22 : 19, selected ? 9.5 : 8, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Optional step progress arc around ground ring
    if (Number.isFinite(progress) && progress > 0) {
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = "#f7d154";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(
        0,
        2,
        23,
        10,
        0,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress)
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  // Flip horizontal for facing direction
  ctx.save();
  ctx.translate(0, -walkBob);
  ctx.scale(facing, 1);

  if (castKey === "pickle_rick") {
    drawPickleRick(ctx, t, legSwing, armWork, blink, working);
  } else if (castKey === "meeseeks") {
    drawMeeseeks(ctx, t, legSwing, armWork, blink, working, stressed);
  } else if (castKey === "butter_bot") {
    drawButterBot(ctx, t, moving, working);
  } else if (castKey === "poopy") {
    drawPoopy(ctx, t, legSwing, armWork, blink, working);
  } else if (castKey === "birdperson") {
    drawBirdperson(ctx, t, legSwing, armWork, blink, working);
  } else if (castKey === "squanchy") {
    drawSquanchy(ctx, t, legSwing, armWork, blink, working);
  } else {
    drawHumanoid(ctx, castKey, t, legSwing, armWork, blink, working, stressed);
  }

  ctx.restore();
  ctx.restore();
}

function drawHumanoid(ctx, castKey, t, legSwing, armWork, blink, working, stressed) {
  const isRick = castKey === "rick" || castKey === "tiny_rick" || castKey === "doofus_rick";
  const isTiny = castKey === "tiny_rick";
  const isMorty = castKey === "morty" || castKey === "evil_morty";
  const isSummer = castKey === "summer";
  const isBeth = castKey === "beth";
  const isJerry = castKey === "jerry";

  const bodyScale = isTiny ? 0.84 : isMorty ? 0.92 : 1.0;
  ctx.save();
  ctx.scale(bodyScale, bodyScale);

  const skin = isRick ? "#e2dad0" : "#f2cbb0";
  const pantsColor = isRick
    ? "#7c6752"
    : isSummer
      ? "#e5e7eb"
      : isBeth
        ? "#334155"
        : isJerry
          ? "#5c4d3c"
          : "#3b6ea5";

  // Legs
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.1;
  ctx.lineCap = "round";

  // Left leg
  ctx.beginPath();
  ctx.moveTo(-4, -13);
  ctx.lineTo(-5 - legSwing * 0.6, -2);
  ctx.strokeStyle = pantsColor;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Right leg
  ctx.beginPath();
  ctx.moveTo(4, -13);
  ctx.lineTo(5 + legSwing * 0.6, -2);
  ctx.strokeStyle = pantsColor;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Shoes
  ctx.fillStyle = isRick ? "#1e293b" : "#f8fafc";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(-5 - legSwing * 0.6, -1, 4.5, 2.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(5 + legSwing * 0.6, -1, 4.5, 2.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Torso
  const shirtColor = isRick
    ? castKey === "tiny_rick"
      ? "#ef4444"
      : "#6ad3de"
    : isMorty
      ? "#f7d154"
      : isSummer
        ? "#f472b6"
        : isBeth
          ? "#e11d48"
          : "#4d7c3f";

  ctx.fillStyle = shirtColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-9, -30, 18, 19, 5);
  ctx.fill();
  ctx.stroke();

  if (isJerry) {
    // Jerry's light green chest stripe
    ctx.fillStyle = "#a3e635";
    ctx.fillRect(-8, -24, 16, 4);
  }

  // Rick's iconic open white lab coat
  if (isRick) {
    ctx.fillStyle = "#f1f5f9";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    // Left lapel + coat side
    ctx.beginPath();
    ctx.moveTo(-11, -30);
    ctx.lineTo(-4, -30);
    ctx.lineTo(-5, -10);
    ctx.lineTo(-12, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Right coat side
    ctx.beginPath();
    ctx.moveTo(4, -30);
    ctx.lineTo(11, -30);
    ctx.lineTo(12, -10);
    ctx.lineTo(5, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Arms
  const sleeveColor = isRick ? "#f1f5f9" : shirtColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  // Back arm
  ctx.beginPath();
  ctx.moveTo(-9, -27);
  ctx.lineTo(-14, -18 - armWork * 0.6);
  ctx.strokeStyle = sleeveColor;
  ctx.lineWidth = 4.6;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Front arm (holding portal gun if Rick working!)
  ctx.beginPath();
  ctx.moveTo(9, -27);
  const handX = working ? 16 : 13;
  const handY = working ? -22 + armWork * 0.7 : -18 + armWork * 0.5;
  ctx.lineTo(handX, handY);
  ctx.strokeStyle = sleeveColor;
  ctx.lineWidth = 4.6;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Tiny portal gun in Rick's hand when working
  if (isRick && working) {
    ctx.save();
    ctx.translate(handX + 3, handY - 1);
    ctx.fillStyle = "#e2e8f0";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-2, -3, 9, 5, 1.5);
    ctx.fill();
    ctx.stroke();
    // Glowing green vial on top
    ctx.fillStyle = "#78f542";
    ctx.beginPath();
    ctx.arc(2.5, -4.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Hair behind head
  if (isRick && castKey !== "doofus_rick") {
    drawSpikyRickHair(ctx, 0, -43, 0.92, "#92dff3");
  } else if (isSummer) {
    // Ponytail
    ctx.fillStyle = "#e76f2a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(-12, -42, 6, 8, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isBeth) {
    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, -43, 14, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head
  ctx.fillStyle = skin;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (isRick) {
    ctx.ellipse(0, -42, 10.5, 13, 0, 0, Math.PI * 2);
  } else {
    ctx.arc(0, -41, 11.5, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  // Top Hair
  if (castKey === "doofus_rick") {
    ctx.fillStyle = "#8ee3f5";
    ctx.beginPath();
    ctx.arc(0, -45, 12, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isMorty) {
    ctx.fillStyle = "#8b5a2b";
    ctx.beginPath();
    ctx.arc(0, -43, 12.2, Math.PI * 0.95, Math.PI * 2.08);
    ctx.quadraticCurveTo(6, -47, 0, -46);
    ctx.quadraticCurveTo(-6, -47, -12, -43);
    ctx.fill();
    ctx.stroke();
  } else if (isSummer) {
    ctx.fillStyle = "#e76f2a";
    ctx.beginPath();
    ctx.arc(0, -44, 12, Math.PI * 0.95, Math.PI * 2.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isJerry) {
    ctx.fillStyle = "#6d4c33";
    ctx.beginPath();
    ctx.arc(0, -45, 11.5, Math.PI * 1.05, Math.PI * 1.95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Eyes
  drawEyes(
    ctx,
    1.5,
    -42,
    4.2,
    3.5,
    1.0,
    blink,
    stressed || castKey === "evil_morty",
    castKey === "evil_morty"
  );

  // Rick's unibrow + green drool!
  if (isRick) {
    ctx.fillStyle = "#8ee3f5";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-5.5, -48.5, 13.5, 3.2, 1.5);
    ctx.fill();
    ctx.stroke();

    // Mouth + green drool
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2, -35);
    ctx.lineTo(5, -35.5);
    ctx.stroke();

    if (castKey !== "doofus_rick") {
      ctx.fillStyle = "#78f542";
      ctx.beginPath();
      ctx.ellipse(2.2, -33.2, 2.3, 1.9, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Mouth
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (isMorty && working) {
      // Classic anxious Morty squiggle mouth
      ctx.moveTo(-3, -34);
      ctx.quadraticCurveTo(0, -36.5, 2, -34);
      ctx.quadraticCurveTo(4, -36.5, 6, -34);
    } else {
      ctx.arc(1.5, -35.5, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawPickleRick(ctx, t, legSwing, armWork, blink, working) {
  // Rat-mech legs
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-4, -10);
  ctx.lineTo(-6 - legSwing * 0.6, -1);
  ctx.moveTo(4, -10);
  ctx.lineTo(6 + legSwing * 0.6, -1);
  ctx.stroke();

  // Pickle body
  ctx.fillStyle = "#4ca832";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-10, -44, 20, 36, 10);
  ctx.fill();
  ctx.stroke();

  // Pickle bumps
  ctx.fillStyle = "#367f22";
  for (const [bx, by] of [
    [-6, -38],
    [6, -34],
    [-5, -18],
    [5, -14],
    [0, -23],
  ]) {
    ctx.beginPath();
    ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mech arms
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-10, -28);
  ctx.lineTo(-16, -22 - armWork * 0.7);
  ctx.moveTo(10, -28);
  ctx.lineTo(17, -23 + armWork * 0.7);
  ctx.stroke();

  // Eyes & Rick unibrow
  drawEyes(ctx, 1, -34, 4, 3.4, 0.8, blink, working);
  ctx.fillStyle = "#8ee3f5";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-6, -40.5, 13.5, 3, 1.5);
  ctx.fill();
  ctx.stroke();

  // Big manic grin
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-4.5, -28, 10, 4.5, 2);
  ctx.fill();
  ctx.stroke();
}

function drawMeeseeks(ctx, t, legSwing, armWork, blink, working, stressed) {
  const cyan = stressed ? "#30c4e8" : "#38d9f5";

  // Slender blue legs
  ctx.lineCap = "round";
  for (const [sx, swing] of [
    [-3.5, -legSwing * 0.7],
    [3.5, legSwing * 0.7],
  ]) {
    ctx.beginPath();
    ctx.moveTo(sx, -15);
    ctx.lineTo(sx + swing * 0.7, -1);
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Slender blue torso
  ctx.fillStyle = cyan;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-7.5, -31, 15, 18, 6);
  ctx.fill();
  ctx.stroke();

  // Eager raised / typing arms
  const wave = working ? Math.sin(t * 18) * 5 : Math.sin(t * 6) * 2;
  for (const [ax, dir] of [
    [-7.5, -1],
    [7.5, 1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(ax, -27);
    ctx.lineTo(ax + dir * 8, -22 + wave * dir);
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Head
  ctx.fillStyle = cyan;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -40, 10, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Iconic orange tuft of hair on top!
  ctx.fillStyle = "#ff7b29";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-4, -50);
  ctx.lineTo(-2, -57);
  ctx.lineTo(1, -52);
  ctx.lineTo(4, -56);
  ctx.lineTo(4, -49);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wide eager eyes
  drawEyes(ctx, 1, -41, 3.8, 3.4, 0.8, blink, stressed);

  // Huge Meeseeks smile ("Can do!")
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(1, -35.5, 4.5, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sweat drop if overdue / stressed
  if (stressed) {
    ctx.fillStyle = "#bae6fd";
    ctx.beginPath();
    ctx.ellipse(-9, -45 + Math.sin(t * 9) * 1.5, 2, 3.2, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawButterBot(ctx, t, moving, working) {
  // Tank treads
  ctx.fillStyle = "#334155";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-12, -9, 24, 9, 4);
  ctx.fill();
  ctx.stroke();

  // Tread wheels
  ctx.fillStyle = "#94a3b8";
  for (const wx of [-7, 0, 7]) {
    ctx.beginPath();
    ctx.arc(wx, -4.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Metal neck & chassis
  ctx.fillStyle = "#cbd5e1";
  ctx.beginPath();
  ctx.roundRect(-7, -23, 14, 15, 3);
  ctx.fill();
  ctx.stroke();

  // Cute robotic arms
  const lift = working ? Math.sin(t * 14) * 4 : 0;
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-7, -18);
  ctx.lineTo(-14, -14 - lift);
  ctx.moveTo(7, -18);
  ctx.lineTo(14, -14 + lift);
  ctx.stroke();

  // Optic sensor head
  ctx.fillStyle = "#e2e8f0";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-9, -35, 18, 11, 4);
  ctx.fill();
  ctx.stroke();

  // Glowing cyan lens
  ctx.fillStyle = "#0ea5e9";
  ctx.beginPath();
  ctx.arc(1, -29.5, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#e0f2fe";
  ctx.beginPath();
  ctx.arc(2.2, -30.5, 1.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawPoopy(ctx, t, legSwing, armWork, blink, working) {
  // Legs
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-3, -12);
  ctx.lineTo(-4 - legSwing * 0.5, -1);
  ctx.moveTo(3, -12);
  ctx.lineTo(4 + legSwing * 0.5, -1);
  ctx.stroke();

  // Blue shirt
  ctx.fillStyle = "#38bdf8";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-7, -28, 14, 17, 4);
  ctx.fill();
  ctx.stroke();

  // Cylinder yellow head
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.roundRect(-7.5, -47, 15, 20, 7);
  ctx.fill();
  ctx.stroke();

  // Black Top Hat!
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.roundRect(-11, -49, 22, 3.5, 1.5);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-7, -60, 14, 12, 2);
  ctx.fill();
  ctx.stroke();

  drawEyes(ctx, 1, -40, 3.4, 3, 0.7, blink, false);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(1, -34, 3, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();
}

function drawBirdperson(ctx, t, legSwing, armWork, blink, working) {
  // Wings behind body
  const flap = working ? Math.sin(t * 9) * 3 : 0;
  ctx.fillStyle = "#64748b";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-8, -28);
  ctx.lineTo(-22, -34 - flap);
  ctx.lineTo(-19, -15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(8, -28);
  ctx.lineTo(22, -34 + flap);
  ctx.lineTo(19, -15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Legs
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-4, -12);
  ctx.lineTo(-5 - legSwing * 0.5, -1);
  ctx.moveTo(4, -12);
  ctx.lineTo(5 + legSwing * 0.5, -1);
  ctx.stroke();

  // Torso + harness
  ctx.fillStyle = "#94a3b8";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-9, -31, 18, 20, 5);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-8, -30);
  ctx.lineTo(8, -13);
  ctx.moveTo(8, -30);
  ctx.lineTo(-8, -13);
  ctx.stroke();

  // Head + beak
  ctx.fillStyle = "#cbd5e1";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -41, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawEyes(ctx, 1, -42, 4, 3, 0.7, blink, false);

  // Gold beak
  ctx.fillStyle = "#eab308";
  ctx.beginPath();
  ctx.moveTo(1, -40);
  ctx.lineTo(7, -37);
  ctx.lineTo(1, -35);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawSquanchy(ctx, t, legSwing, armWork, blink, working) {
  ctx.strokeStyle = "#eab308";
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-4, -12);
  ctx.lineTo(-5 - legSwing * 0.6, -1);
  ctx.moveTo(4, -12);
  ctx.lineTo(5 + legSwing * 0.6, -1);
  ctx.stroke();

  // Scruffy cat body
  ctx.fillStyle = "#facc15";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-9, -29, 18, 18, 6);
  ctx.fill();
  ctx.stroke();

  // Cat ears + head
  ctx.beginPath();
  ctx.moveTo(-9, -44);
  ctx.lineTo(-11, -55);
  ctx.lineTo(-2, -48);
  ctx.lineTo(2, -48);
  ctx.lineTo(11, -55);
  ctx.lineTo(9, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -39, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawEyes(ctx, 1, -40, 3.8, 3.2, 0.8, blink, working);
  ctx.fillStyle = "#fb923c";
  ctx.beginPath();
  ctx.arc(1, -36, 2, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Draw an iconic Rick & Morty swirling interdimensional green portal!
 */
export function drawPortal(ctx, x, y, radius, t, alpha = 1) {
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  if (radius <= 1 || clampedAlpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = clampedAlpha;

  // Outer green plasma glow
  const glow = ctx.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius * 1.45);
  glow.addColorStop(0, "rgba(218, 255, 112, 0.92)");
  glow.addColorStop(0.45, "rgba(120, 245, 66, 0.72)");
  glow.addColorStop(0.75, "rgba(32, 198, 72, 0.32)");
  glow.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.45, radius * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();

  // Organic wobbly portal silhouette
  ctx.save();
  ctx.scale(1, 0.68); // isometric floor perspective
  ctx.rotate(t * 1.4);

  const layers = [
    { r: radius, color: "#159947", wobble: 0.14, freq: 7, phase: 0 },
    { r: radius * 0.84, color: "#4de644", wobble: 0.16, freq: 6, phase: 1.4 },
    { r: radius * 0.62, color: "#b6ff4d", wobble: 0.18, freq: 5, phase: 2.8 },
    { r: radius * 0.34, color: "#ecffb8", wobble: 0.12, freq: 4, phase: 4.1 },
  ];

  for (const layer of layers) {
    ctx.beginPath();
    const steps = 32;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const r =
        layer.r *
        (1 + Math.sin(a * layer.freq + t * 3.5 + layer.phase) * layer.wobble);
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.fill();
  }

  // Swirling dark emerald streaks
  ctx.strokeStyle = "#0e6b34";
  ctx.lineWidth = Math.max(1.5, radius * 0.08);
  ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const startA = (i * Math.PI) / 2 + t * 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (0.45 + (i % 2) * 0.22), startA, startA + 1.05);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Draw Rick's iconic Space Cruiser parked in the Garage bay.
 */
export function drawSpaceCruiser(ctx, x, y, t, powered = true) {
  ctx.save();
  ctx.translate(x, y);

  // Hover shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.ellipse(0, 14, 54, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  const hover = powered ? Math.sin(t * 2.4) * 2.5 : 0;
  ctx.translate(0, hover);

  // Thruster glow
  if (powered) {
    const thr = ctx.createRadialGradient(-44, 0, 2, -48, 0, 24);
    thr.addColorStop(0, "rgba(120, 245, 66, 0.85)");
    thr.addColorStop(1, "rgba(120, 245, 66, 0)");
    ctx.fillStyle = thr;
    ctx.beginPath();
    ctx.arc(-48, 0, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer grey saucer rim
  ctx.fillStyle = "#64748b";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 2, 50, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner metallic hull
  ctx.fillStyle = "#94a3b8";
  ctx.beginPath();
  ctx.ellipse(0, -1, 40, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Headlight cones (trash-can headlights!)
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.ellipse(38, -8, 6, 4.5, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(38, 10, 6, 4.5, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glass cockpit dome
  const domeGrad = ctx.createRadialGradient(-4, -12, 2, 0, -6, 24);
  domeGrad.addColorStop(0, "#cffafe");
  domeGrad.addColorStop(0.55, "#38bdf8");
  domeGrad.addColorStop(1, "#0369a1");
  ctx.fillStyle = domeGrad;
  ctx.beginPath();
  ctx.ellipse(0, -5, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glass glint
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(-6, -10, 7, 3, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw a clickable Meeseeks Box prop!
 */
export function drawMeeseeksBox(ctx, x, y, t, activeCount = 0) {
  ctx.save();
  ctx.translate(x, y);

  // Pedestal glow
  if (activeCount > 0) {
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 32);
    g.addColorStop(0, "rgba(56, 217, 245, 0.55)");
    g.addColorStop(1, "rgba(56, 217, 245, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
  }

  // Isometric cyan cube
  ctx.fillStyle = "#0ea5e9";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-14, -14, 28, 26, 4);
  ctx.fill();
  ctx.stroke();

  // Top face
  ctx.fillStyle = "#38d9f5";
  ctx.beginPath();
  ctx.roundRect(-14, -18, 28, 12, 3);
  ctx.fill();
  ctx.stroke();

  // Big yellow-white top button
  const pulse = activeCount > 0 ? Math.sin(t * 7) * 1.2 : 0;
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.ellipse(0, -14 + pulse * 0.3, 6.5, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Tiny "M" emblem
  ctx.fillStyle = "#082f49";
  ctx.font = "700 10px 'Plus Jakarta Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("M", 0, 4);

  ctx.restore();
}

/**
 * Draw a Plumbus on a display pedestal (everyone has one in their Citadel!).
 */
export function drawPlumbus(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  // Pedestal
  ctx.fillStyle = "#1e293b";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 6, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Plumbus body (pinkish)
  ctx.fillStyle = "#f9a8d4";
  ctx.beginPath();
  ctx.ellipse(0, -4, 7.5, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-3, -15, 6, 11, 3);
  ctx.fill();
  ctx.stroke();
  // Chumble nubs
  ctx.fillStyle = "#f472b6";
  ctx.beginPath();
  ctx.arc(-6, -11, 2.5, 0, Math.PI * 2);
  ctx.arc(6, -11, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
