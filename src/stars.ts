import { createRenderer } from "./star-renderer";

// Coordinates in the supplied logo, normalized to a 3200px square.
const eyeBoundary = 1381; // Halfway between the eyes and the rounded ends of the smile.

function facePart(x: number, y: number) {
  if (y >= eyeBoundary) return "smile";
  return x < 0 ? "leftEye" : "rightEye";
}

function insideFace(x: number, y: number) {
  const side = Math.abs(x);
  if (y < eyeBoundary) return (side - 785) ** 2 + (y - 916) ** 2 < 370 ** 2;
  // Distance to the lower semicircle, including the two rounded ends.
  if (y < 1800) return (side - 770) ** 2 + (y - 1800) ** 2 < 324 ** 2;
  const radiusSquared = side ** 2 + (y - 1800) ** 2;
  return radiusSquared > (770 - 324) ** 2 && radiusSquared < (770 + 324) ** 2;
}

// Each light profile occupies one layer of the WebGL texture array.
export function sprite(edge: string, halo: string, rays = 0, coreRadius = 0.06, center = "#fff") {
  const flare = rays > 0;
  const image = document.createElement("canvas");
  image.width = image.height = 256;
  const pen = image.getContext("2d")!;
  const r = image.width / 2;
  pen.translate(r, r);
  pen.scale(r, r);
  function light(stretch: number, core: number) {
    pen.save();
    pen.scale(1, stretch);
    const gradient = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, center);
    gradient.addColorStop(core * 0.6, center);
    gradient.addColorStop(core, edge + "da");
    gradient.addColorStop(core * 1.5, halo + "73");
    gradient.addColorStop(core * 2.5, halo + "23");
    if (flare) gradient.addColorStop(0.5, halo + "06");
    gradient.addColorStop(1, halo + "00");
    pen.fillStyle = gradient;
    pen.fillRect(-1, -1, 2, 2);
    pen.restore();
  }
  light(1, flare ? coreRadius : 0.24);
  if (flare) {
    for (let i = 0; i < rays / 2; i++) {
      light(0.018, 0.12);
      pen.rotate(2 * Math.PI / rays);
    }
  }
  return image;
}

const ice = sprite("#4fbaff", "#007bff");
const white = sprite("#d5edff", "#89c8ff");
const amber = sprite("#ffe5d4", "#ffb18b");
const beacon = sprite("#d5eeff", "#70b9ff", 6);
const pearl = sprite("#f8f9ff", "#ccdfff", 4);
const glint = sprite("#f8fcff", "#93caff", 4, 0.075);
const gold = sprite("#fff1e7", "#ffb989", 8);
export const starSprites = [ice, white, amber, beacon, pearl, gold, glint];

// Keep the brightest stars spread across both eyes and the smile.
const highlights = [
  [-875, 820, beacon, 64], [-650, 1040, pearl, 38],
  [690, 990, pearl, 54], [920, 790, gold, 42],
  [-780, 1730, pearl, 46], [-700, 2180, gold, 38],
  [-370, 2510, beacon, 58], [95, 2630, pearl, 36],
  [560, 2330, pearl, 48], [830, 1850, beacon, 60],
] as const;

type Shape = "dynamic island" | "face" | "circle" | "horizon" | {
  points: [number, number][];
  tips: readonly (readonly [number, number, HTMLCanvasElement, number])[];
  tipPoints: [number, number][];
  // Wide lettering is drawn larger than the other shapes, with less scatter to stay legible.
  lettering?: boolean;
};

export async function miziusPoints() {
  const logo = new Image();
  logo.src = "/mizius.png";
  await logo.decode();
  const mask = document.createElement("canvas");
  mask.width = mask.height = 320;
  const ctx = mask.getContext("2d")!;
  ctx.drawImage(logo, 0, 0, mask.width, mask.height);
  const { points } = maskPoints(ctx);
  return { points, tips: [], tipPoints: points };
}

export function missingPoints() {
  const mask = document.createElement("canvas");
  mask.width = 900;
  mask.height = 360;
  const ctx = mask.getContext("2d")!;
  ctx.font = "bold 360px Arial, sans-serif";
  ctx.textAlign = "center";
  const metrics = ctx.measureText("404");
  const baseline = (mask.height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
  ctx.fillText("404", mask.width / 2, baseline);
  const { points } = maskPoints(ctx);
  return { points, tips: [], tipPoints: points };
}

export function questionPoints() {
  const mask = document.createElement("canvas");
  mask.width = mask.height = 440;
  const ctx = mask.getContext("2d")!;
  ctx.lineWidth = 56;
  ctx.lineCap = "round";
  ctx.stroke(new Path2D("M107 129 C107 0 336 0 336 129 C336 211 220 202 220 281"));
  ctx.arc(220, 384, 35, 0, Math.PI * 2);
  ctx.fill();
  const { points } = maskPoints(ctx);
  return { points, tips: [], tipPoints: points };
}

export function birdPoints() {
  const mask = document.createElement("canvas");
  mask.width = 480;
  mask.height = 400;
  const ctx = mask.getContext("2d")!;
  ctx.scale(20, 20);
  ctx.fill(new Path2D(
    "M24 2.4 Q22.65 3 21.17 3.18 Q22.8 2.2 23.34 .46 Q21.9 1.31 20.21 1.65 " +
    "A4.93 4.93 0 0 0 11.82 6.14 Q5.6 5.85 1.67 1 " +
    "Q-.44 5 3.19 7.57 Q2 7.53 .96 6.96 Q1 11 4.91 11.85 " +
    "Q3.8 12.16 2.69 11.94 Q3.86 15.36 7.29 15.36 Q4 17.96 0 17.4 " +
    "C9.7 23.5 21.54 16.65 21.54 5.58 L21.53 4.94 Q23 3.89 24 2.4Z"
  ));
  const { points } = maskPoints(ctx);
  return { points, tips: [], tipPoints: points };
}

export function anytypePoints() {
  const mask = document.createElement("canvas");
  mask.width = mask.height = 440;
  const ctx = mask.getContext("2d")!;
  // Inner marks of the Anytype icon, without the rounded tile.
  ctx.scale(30, 30);
  ctx.fillRect(1.677, 0, 9.323, 3);
  ctx.fillRect(11, 3, 3, 11.666);
  ctx.arc(4.833, 9.833, 4.833, 0, 2 * Math.PI);
  ctx.fill();
  const { points } = maskPoints(ctx);
  return { points, tips: [], tipPoints: points };
}

export async function vsqPoints() {
  const font = "bold 400px Libron";
  const exponent = "bold 160px Libron";
  await document.fonts.load(font, "V2");
  const mask = document.createElement("canvas");
  const ctx = mask.getContext("2d")!;
  ctx.font = font;
  const v = ctx.measureText("V");
  ctx.font = exponent;
  const two = ctx.measureText("2");
  const right = v.actualBoundingBoxLeft + v.actualBoundingBoxRight + 16;
  const baseline = v.actualBoundingBoxAscent + two.actualBoundingBoxAscent * 0.45;
  mask.width = Math.ceil(right + two.actualBoundingBoxLeft + two.actualBoundingBoxRight);
  mask.height = Math.ceil(baseline + v.actualBoundingBoxDescent);
  ctx.font = font;
  ctx.fillText("V", v.actualBoundingBoxLeft, baseline);
  ctx.font = exponent;
  ctx.fillText("2", right + two.actualBoundingBoxLeft, two.actualBoundingBoxAscent);
  const { points } = maskPoints(ctx);
  return { points, tips: [], tipPoints: points };
}

export async function critismPoints() {
  const font = "bold 300px Libron";
  await document.fonts.load(font, "critism");
  const mask = document.createElement("canvas");
  const ctx = mask.getContext("2d")!;
  // Extra space keeps the letters apart on narrow screens.
  const spacing = 26;
  const letters = [..."critism"];
  ctx.font = font;
  const metrics = ctx.measureText("critism");
  mask.width = Math.ceil(metrics.width + spacing * (letters.length - 1));
  mask.height = Math.ceil(metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent);
  ctx.font = font;
  let x = 0;
  for (const letter of letters) {
    ctx.fillText(letter, x, metrics.actualBoundingBoxAscent);
    x += ctx.measureText(letter).width + spacing;
  }
  const { points } = maskPoints(ctx);
  return { points, tips: [], tipPoints: points, lettering: true };
}

export async function elevenPoints() {
  const font = "italic 320px Libron";
  await document.fonts.load(font, "11");
  const mask = document.createElement("canvas");
  const ctx = mask.getContext("2d")!;
  ctx.font = font;
  const metrics = ctx.measureText("11");
  const width = mask.width = Math.ceil(metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight);
  const height = mask.height = Math.ceil(metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent);
  ctx.font = font;
  const digitWidth = ctx.measureText("1").width;
  const spacing = digitWidth * 0.8;
  const left = metrics.actualBoundingBoxLeft + (metrics.width - spacing - digitWidth) / 2;
  ctx.fillText("1", left, metrics.actualBoundingBoxAscent);
  ctx.fillText("1", left + spacing, metrics.actualBoundingBoxAscent);

  const { points, scale } = maskPoints(ctx);
  // Pixels are in row order. Use the right edge of the top row of the second digit.
  const y = points[0][1];
  let x = points[0][0];
  for (const [u, v] of points) {
    if (v !== y) break;
    x = u;
  }
  const tips = [[x - spacing / scale, y, glint, 36], [x, y, glint, 36]] as const;
  const tipPoints = points.filter(([, v]) => v < y + 0.07);
  return { points, tips, tipPoints };
}

function maskPoints(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const scale = Math.max(width, height);
  const points: [number, number][] = [];
  for (let i = 0; i < width * height; i++) {
    if (pixels[i * 4 + 3] > 127) {
      points.push([(i % width - width / 2) / scale, (Math.floor(i / width) - height / 2) / scale]);
    }
  }
  return { points, scale };
}

function makeStar(shape: Shape | null, width: number, height: number, size: number, index: number, galaxy: HTMLCanvasElement | null, vsq: boolean) {
  const highlight = shape === "dynamic island" ? undefined : shape === "face" ? highlights[index] : (shape === "circle" || shape === "horizon")
    ? (index === 0 ? [0, -0.5, glint, 162] as const : undefined)
    : shape?.tips[index];
  let part: ReturnType<typeof facePart> | null = null;
  let x = Math.random() * width;
  let y = Math.random() * height;
  if (shape === "dynamic island") {
    x = width / 2;
    y = height * 0.4;
  } else if (shape === "circle" || shape === "horizon") {
    x = width / 2;
    y = (shape === "circle" ? height * .50 : height / 3) - size / 2;
  } else if (shape && shape !== "face") {
    const pool = Math.random() < 0.04 ? shape.tipPoints : shape.points;
    const [u, v] = highlight ?? pool[Math.floor(Math.random() * pool.length)];
    const scatter = () => highlight ? 0 : size * (shape.lettering ? 0.004 : 0.018) * (Math.random() + Math.random() - 1);
    const span = shape.lettering ? Math.min(size * 2.1, width * 0.9) : size;
    x = width / 2 + span * u + scatter();
    y = height * (shape.lettering ? 0.46 : 0.5) + span * v + scatter();
  } else if (shape === "face") {
    if (highlight) {
      [x, y] = highlight;
    } else {
      do {
        x = Math.random() * 2320 - 1160;
        y = Math.random() * 2400 + 530;
      } while (!insideFace(x, y));
    }
    part = facePart(x, y);
    if (!highlight) {
      // Scatter around the sampled point so the density fades across the outline.
      const spread = 58 * Math.sqrt(-2 * Math.log(1 - Math.random()));
      const direction = Math.random() * Math.PI * 2;
      x += spread * Math.cos(direction);
      y += spread * Math.sin(direction);
    }
    x = width / 2 + x * size / 2400;
    y = height / 2 + (y - 1720) * size / 2400;
  } else if (galaxy && !vsq) {
    if (Math.random() < 0.72) {
      const offset = x / width - 0.5;
      const spread = Math.random() < 0.35 ? 0.035 : 0.09 + 0.13 * (1 - 2 * Math.abs(offset));
      y = height * (0.53 - 0.34 * offset + spread * (Math.random() + Math.random() + Math.random() - 1.5));
    }
  } else if (!vsq && Math.random() < 0.78) {
    // A broad arc of dust with a narrow, denser ridge.
    const offset = x / width - 0.5;
    const spread = Math.random() < 0.22 ? 0.045 : 0.29;
    const noise = Math.random() + Math.random() + Math.random() - 1.5;
    y = height * (0.32 + 1.35 * offset ** 2 + spread * noise);
  }

  const angle = Math.atan2(y - height / 2, x - width / 2) + Math.random() - 0.5;
  const speed = Math.hypot(width, height) * (0.65 + Math.random());
  const tint = Math.random();
  const scale = Math.min(1.25, Math.max(0.65, Math.sqrt(width * height / 1500000)));
  const radius = highlight ? highlight[3] * size / 420 : scale * (shape
    ? 1.9 + 3.4 * Math.random() ** 2 + 7 * Math.random() ** 48
    : 1.45 + 2.4 * Math.random() ** 3);
  const mass = Math.min(1, Math.max(0, ((highlight ? radius / 5.25 : radius / 2) - 1) / 13));
  const depth = Math.random();
  const returnRate = shape && !highlight ? 1.53 - 0.15 * depth : 1.48;
  const decayRate = returnRate * 2.3 / Math.sqrt(0.65 + 1.75 * mass ** 2 * (3 - 2 * mass));
  const backgroundFade = vsq && !shape
    ? 0.08 + 0.84 * (1 - Math.exp(-((x - width / 2) ** 2 + (y - height * 0.4) ** 2) / size ** 2))
    : galaxy && !shape
    ? Math.min(1, 0.18 + Math.hypot(x - width / 2, y - height / 2) / size)
    : 1;
  return {
    image: vsq && galaxy ? galaxy : highlight?.[2] ?? (tint < 0.12 ? amber : tint < (shape ? 0.79 : 0.55) ? galaxy ?? white : galaxy ? white : ice),
    part,
    radius,
    x, y, dx: 0, dy: 0,
    driftX: 0, driftY: 0,
    returnRate, decayRate, travelScale: 1 / (decayRate - returnRate),
    frequency: 0.22 + depth * 0.28, drift: 2 + depth * 5,
    delay: 0.48 * x / width + depth * 0.24,
    sensitivity: (highlight ? 0.1 : shape ? 0.3 : 0.025) * (1 + 0.2 * depth),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    phase: Math.random() * Math.PI * 2,
    depth,
    brightness: highlight ? 1 : shape ? 0.65 + Math.random() * 0.35 : backgroundFade * (0.15 + Math.random() * 0.53),
  };
}

export type Star = ReturnType<typeof makeStar>;

const galaxies = [
  { kind: "spiral", scale: 1, tilt: -.45, ratio: .5 },
  { kind: "two-arm", scale: .92, tilt: -.72, ratio: .5, upperLeft: true },
  { kind: "disk", scale: .76, tilt: .38, ratio: .14 },
  { kind: "ring", scale: .53, tilt: 1.08, ratio: .76 },
];

function galaxyLayout(width: number, height: number, size: number, samples: number[]) {
  const gap = Math.min(12, width * .025, height * .025);
  const base = Math.min(width * .43, height * .34);
  const reserved = [
    { x: width / 2, y: height / 2, w: size * .47 + gap, h: size * .19 + gap },
    { x: width / 2, y: height, w: 60, h: height * .11 },
  ];
  function place(galaxy: typeof galaxies[number], index: number, offset: number, occupied: typeof reserved) {
    const { scale, kind } = galaxy;
    const narrow = width < height * 2;
    const tilt = galaxy.tilt * (narrow ? .25 + samples[offset + index] * .38 : 1);
    const ratio = galaxy.ratio * (narrow && (kind === "spiral" || kind === "two-arm") ? .7 : 1);
    // Project the tilted ellipse onto each axis, including its outermost stars.
    const w = Math.hypot(Math.cos(tilt), ratio * Math.sin(tilt));
    const h = Math.hypot(Math.sin(tilt), ratio * Math.cos(tilt));
    for (let radius = base * scale; radius >= 8; radius *= .94) {
      const rx = radius * w + gap;
      const ry = radius * h + gap;
      if (rx * 2 > width || ry * 2 > height) continue;
      for (let j = 0; j < 256; j += 2) {
        const i = index * 256 + (offset + j) % 256;
        const x = rx + samples[i] * (width - 2 * rx) * (galaxy.upperLeft ? .16 : 1);
        const y = ry + samples[i + 1] * (height - 2 * ry) * (galaxy.upperLeft ? .32 : 1);
        if (occupied.some(b => Math.abs(x - b.x) < rx + b.w && Math.abs(y - b.y) < ry + b.h)) continue;
        occupied.push({ x, y, w: rx, h: ry });
        return { ...galaxy, x, y, radius, tilt, ratio };
      }
    }
  }

  // Try different starting positions and keep the layout with the least shrinkage.
  let best: ReturnType<typeof place>[] = [];
  let bestScore = -1;
  for (let offset = 0; offset < 256; offset += 8) {
    const occupied = [...reserved];
    const layout: typeof best = [];
    const order = [0, 2, 3];
    layout[1] = place(galaxies[1], 1, offset, occupied);
    for (let j = 0; j < order.length; j++) {
      const i = order[(j + offset / 8) % order.length];
      layout[i] = place(galaxies[i], i, offset, occupied);
    }
    const score = layout.reduce((sum, p, i) => sum + (p ? Math.sqrt(p.radius / galaxies[i].scale) : 0), 0);
    if (score > bestScore) {
      best = layout;
      bestScore = score;
    }
    if (layout.every((p, i) => p?.radius === base * galaxies[i].scale)) break;
  }
  return best;
}

export function addGalaxy(stars: Star[], width: number, height: number, cx: number, cy: number, radius: number,
  { tilt, ratio, kind }: typeof galaxies[number], tint?: HTMLCanvasElement) {
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const count = Math.min(5200, Math.round(radius * 19));
  for (let i = 0; i < count; i++) {
    const star = makeStar(null, width, height, radius, i, null, false);
    const scatter = Math.random() + Math.random() - 1;
    let r = kind === "ring" && i % 5 ? .75 + scatter * .22 : Math.random() ** 1.35;
    let angle;
    if (kind === "two-arm") {
      // Mix a diffuse disk and central bulge with loosely clustered spiral arms.
      if (Math.random() < .44) {
        angle = Math.random() * Math.PI * 2;
      } else {
        r = .09 + .91 * Math.random() ** 1.25;
        const winding = 2.8 * Math.log1p(5 * r);
        angle = (i % 2) * Math.PI - winding + scatter * (.62 + .45 * r);
      }
    } else if (kind === "spiral") {
      angle = r * 5 + (i % 3) * Math.PI * 2 / 3 + scatter * (i % 4 ? .55 : 2);
    } else {
      angle = Math.random() * Math.PI * 2;
    }
    const x = radius * r * Math.cos(angle);
    const y = radius * r * Math.sin(angle) * ratio;
    star.x = cx + x * cos - y * sin;
    star.y = cy + x * sin + y * cos;
    star.delay = .48 * star.x / width + star.depth * .24;
    star.drift *= .35;
    star.brightness *= kind === "ring" ? .68 : .85 * (1 - r * .8);
    if (kind === "two-arm" && r < .14 && Math.random() > r / .14) star.image = amber;
    else if (tint && i % 6) star.image = tint;
    else if (r < .12) star.image = amber;
    stars.push(star);
  }
}

export type StarScene = {
  sprites?: HTMLCanvasElement[];
  skyDensity?: number;
  background?: (star: Star, width: number, height: number) => void;
  layout: (stars: Star[], width: number, height: number, add: (x: number, y: number) => Star) => void;
  // Animated scenes use four floats per star, x/y displacement, reserved, opacity.
  animate?: (now: number, positions: Float32Array) => void;
  doubleTap?: () => void;
};

export function startStars(canvas: HTMLCanvasElement, input: Shape | StarScene = "face") {
  const custom = typeof input === "object" && "layout" in input;
  const scene = custom ? input : null;
  const shape = custom ? null : input;
  const sprites = [...starSprites, ...(scene?.sprites ?? [])];
  const island = shape === "dynamic island";
  // Smile SiriBubble gradients, sampled along the two ribbons.
  const warm = ["#73f299", "#8cffa6", "#ccffbf", "#ffffeb", "#fffab3", "#ffcc4d", "#ff8026", "#f2591a"];
  const cool = ["#d9338c", "#e640a6", "#b34dff", "#6666ff", "#268cff", "#1accff", "#26d9e6"];
  const colors = island ? [...warm, ...cool].map(color => sprite(color, color, 0, 0.06, color)) : [];
  const orbImages: HTMLCanvasElement[] = [];
  sprites.push(...colors);
  let expanded = false, siri = false;
  let expansion = 0, orb = 0;
  let pulse = 0, beatStart = 0, nextBeat = 0, beat = 0;
  // Simulate bursts of Codex output with short pauses between phrases.
  const beatIntervals = [180, 260, 160, 680, 230, 190, 310, 210, 920];
  let originalStars: Pick<Star, "image" | "radius" | "brightness">[] = [];
  const orbBrightness: number[] = [];
  const missing = !!canvas.dataset.missing;
  // Keep the same placement candidates when the viewport resizes.
  const samples = missing ? Array.from({ length: galaxies.length * 256 }, Math.random) : [];
  const galaxyColors = missing ? [
    sprite("#ff7972", "#db3745", 0, .24, "#ffb9ac"),
    sprite("#ffb05c", "#e45622", 0, .24, "#ffda99"),
    sprite("#59e9da", "#058b98", 0, .24, "#baffef"),
  ] : [];
  sprites.push(...galaxyColors);
  let digitCount = 0;
  const homeFace = shape === "face" && !canvas.dataset.shape;
  const vsq = canvas.dataset.shape === "vsq";
  const galaxy = vsq ? sprite("#ffadd4", "#ff489e") : canvas.dataset.shape === "bird" ? sprite("#ffe4f9", "#ffa4df") : null;
  if (galaxy) sprites.push(galaxy);
  // Give both renderers the same recolored textures without filtering the composited canvas.
  const red = canvas.dataset.shape === "red blobface";
  const monochrome = canvas.dataset.flag === "outdated";
  const palette = monochrome || red ? sprites.map(image => {
    const rays = image === gold ? 8 : image === beacon ? 6 : image === pearl || image === glint ? 4 : 0;
    const core = image === glint ? 0.075 : 0.06;
    return monochrome
      ? sprite("#d8d8d8", "#858585", rays, core, "#ffffff")
      : sprite("#ff3030", "#ef1010", rays, core, "#ff4848");
  }) : sprites;
  const stride = scene?.animate ? 4 : 2;
  let renderer = createRenderer(canvas, palette, stride);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0, height = 0;
  let size = 0;
  let stars: Star[] = [];
  const tipAnchors: Star[] = [];
  let streams: ReturnType<typeof circleStream>[] = [];
  let animatedCount = 0;
  let positions = new Float32Array(0);
  const moving = new Set<number>();
  const wave: { index: number; at: number; vx: number; vy: number }[] = [];
  const reach = 170;
  const cells = new Map<number, number[]>();
  let columns = 0;
  let dragMultiplier = 1;
  let mouseX = Infinity, mouseY = Infinity, pushX = 0, pushY = 0;
  const skyLayer = canvas.parentElement!;
  const start = performance.now();
  let frame = 0, last = 0, next = 0, activeUntil = 0;
  let lost = false;

  function refresh() {
    skyLayer.style.opacity = String(Math.max(0, 1 - scrollY / height));
    if (!frame && !lost && scrollY < height) {
      next = 0;
      frame = requestAnimationFrame(draw);
    }
  }

  function horizonStream() {
    const u = Math.random() * 2 - 1;
    const crest = 0.58 - 0.47 * Math.sqrt(1 - (u / 1.14) ** 2);
    const offset = (Math.random() - Math.random()) * 0.045;
    const phase = Math.random();
    const rate = 0.028 + Math.random() * 0.04;
    const depth = Math.random() < 0.7 ? 0.32 : 0.9;
    return (time: number, star: Star) => {
      const t = (phase + time * rate) % 1;
      star.x = width * (1 + u) / 2;
      star.y = height * (crest + offset + depth * t * t);
    };
  }

  // Most stars follow one semicircle. The rest fall straight through the disk.
  function circleStream() {
    const side = Math.random() < 0.5 ? -1 : 1;
    const radius = size * (0.5 + (Math.random() - Math.random()) * 0.095);
    const angle = Math.random() * Math.PI;
    const top = radius * Math.sin(angle);
    const tail = Math.random() < 0.25 ? height * 0.46 : 0;
    const phase = Math.random();
    const rate = 0.03 + Math.random() * 0.07;
    const rim = Math.random() < 0.55;
    return (time: number, star: Star) => {
      const t = (phase + time * rate) % 1;
      if (rim) {
        star.x = width / 2 + side * radius * Math.sin(t * Math.PI);
        star.y = height * .50 - radius * Math.cos(t * Math.PI);
      } else {
        star.x = width / 2 + radius * Math.cos(angle);
        star.y = height * .50 - top + t * (2 * top + tail);
      }
    };
  }

  function islandStream(_: unknown, index: number) {
    // Keep a denser rim around a filled, rounded rectangle.
    const edge = Math.random() < 0.28;
    const u = Math.random() * 2 - 1;
    const v = Math.random() * 2 - 1;
    const side = Math.random() < 0.78;
    const sx = edge && !side ? Math.sign(u) : u;
    const sy = edge && side ? Math.sign(v) : v;

    // Sample the 172 by 128 SiriBubble in Smile. Its lower rim
    // is brighter, while the translucent interior gets only a few stars.
    const layer = Math.random();
    const rim = layer < 0.16;
    const glass = layer < 0.37;
    const center = layer >= 0.9;
    const upper = layer < 0.635;
    const t = center ? 0.5 + 0.35 * (Math.random() - Math.random()) : Math.random();
    const arch = Math.sin(Math.PI * t);
    let x = 172 * 0.92 * (t - 0.5);
    let y = 128 * (-0.03 + (center ? 0 : upper ? -0.045 : 0.045) * arch);
    let image = palette[1];
    let brightness = 1;
    if (glass) {
      // A capsule consists of two semicircles joined by 44px straight edges.
      const side = Math.random() < 0.5 ? -1 : 1;
      const bottom = Math.random() < (rim ? 0.57 : 0.25) ? 1 : -1;
      const d = t * (22 + 32 * Math.PI);
      const angle = Math.max(0, d - 22) / 64;
      const scale = rim ? 1 : Math.sqrt(Math.random());
      x = side * scale * (Math.min(d, 22) + 64 * Math.sin(angle));
      y = bottom * scale * 64 * Math.cos(angle);
      brightness = rim ? 0.85 : 0.42;
      if (bottom < 0) {
        brightness = rim ? 0.48 : 0.4;
        if (rim && layer < 0.016) brightness = 0;
      }
    } else {
      const thickness = center ? 0.6 : Math.random() < 0.7 ? 1 : 2.4;
      y += (Math.random() * 2 - 1) * 128 * 0.028 * thickness * (0.08 + 0.92 * arch ** 2);
      brightness = (thickness > 1 ? 0.38 : 0.84) * Math.min(1, arch * 3);
      if (!center) {
        const color = upper ? Math.floor(t * warm.length) : warm.length + Math.floor(t * cool.length);
        image = palette[starSprites.length + color];
      }
    }
    orbImages[index] = image;
    orbBrightness[index] = brightness;
    return (time: number, star: Star) => {
      const r = 0.072 + expansion * 0.004;
      const w = 0.32 + expansion * 0.18;
      const h = r + expansion * 0.17;
      const dx = Math.max(0, Math.abs(sx) * w - w + r);
      const dy = Math.max(0, Math.abs(sy) * h - h + r);
      const trim = 1 - r / Math.max(r, Math.hypot(dx, dy));
      const ix = sx * w - Math.sign(sx) * dx * trim;
      const iy = sy * h - Math.sign(sy) * dy * trim;
      const wave = glass || !orb ? 0 : 128 * (0.008 + 0.022 * pulse) * Math.sin(t * 6.4 + time) * arch;
      const stretch = glass ? 0 : (y + 128 * 0.03) * pulse * 0.45;
      const shimmer = glass || !orb ? 0 : 172 * 0.046 * Math.sin(time * 0.45) * arch;
      const scale = orb * 0.46 / 128;
      // Counter most of the renderer's ambient drift so the thin ribbons stay distinct.
      const drift = orb * star.drift * 0.8;
      const phase = time * star.frequency + star.phase;
      star.x = width / 2 - drift * Math.cos(phase) + size * (ix * (1 - orb) + scale * (x + shimmer));
      star.y = height * 0.4 - drift * Math.sin(phase) + size * (iy * (1 - orb) + scale * (y + wave + stretch));
    };
  }

  function shockwave(x: number, y: number) {
    const now = performance.now();
    activeUntil = now + 750;
    stars.forEach((star, index) => {
      const dx = star.x + star.dx - x, dy = star.y + star.dy - y;
      const distance = Math.hypot(dx, dy);
      if (!distance || distance >= reach) return;
      const speed = 180 * (1 - distance / reach) * (0.6 + star.sensitivity);
      wave.push({ index, at: now + distance * 1.5, vx: speed * dx / distance, vy: speed * dy / distance });
    });
    // Apply each impulse once as the wave reaches the star.
    wave.sort((a, b) => b.at - a.at);
  }

  function updateMotion(dt: number) {
    const stroke = Math.hypot(pushX, pushY);
    const strength = dragMultiplier * Math.min(1, 90 / (stroke || 1));
    const target = facePart(mouseX - width / 2, (mouseY - height / 2) * 2400 / size + 1720);
    if (stroke && Number.isFinite(mouseX)) {
      // Animated rows can wrap across the canvas. Use the last rendered offsets
      // for both hit testing and grip, keeping the static grid for the background.
      for (let i = 0; i < animatedCount; i++) {
        const s = stars[i];
        if (positions[4*i+3] > 0 && (mouseX - s.x - positions[4*i]) ** 2 +
            (mouseY - s.y - positions[4*i+1]) ** 2 < reach ** 2) moving.add(i);
      }
      // Only resting stars in the pointer's cell and its neighbors can start moving.
      const col = Math.floor(mouseX / reach), row = Math.floor(mouseY / reach);
      for (let y = row - 1; y <= row + 1; y++) {
        for (let x = Math.max(0, col - 1); x <= Math.min(columns - 1, col + 1); x++) {
          const cell = cells.get(y * columns + x);
          if (!cell) continue;
          for (const i of cell) {
            const s = stars[i];
            if (s.part && s.part !== target) continue;
            if ((mouseX - s.x) ** 2 + (mouseY - s.y) ** 2 < reach ** 2) moving.add(i);
          }
        }
      }
    }

    const changed = moving.size > 0;
    for (const i of moving) {
      const s = stars[i];
      const recovery = Math.exp(-s.returnRate * dt);
      const decay = Math.exp(-s.decayRate * dt);
      const travel = (recovery - decay) * s.travelScale;
      s.dx = s.dx * recovery + s.driftX * travel;
      s.dy = s.dy * recovery + s.driftY * travel;
      s.driftX *= decay;
      s.driftY *= decay;
      if (stroke && (!s.part || s.part === target)) {
        const dx = mouseX - s.x - (i < animatedCount ? positions[4*i] : s.dx);
        const dy = mouseY - s.y - (i < animatedCount ? positions[4*i+1] : s.dy);
        const grip = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / reach) ** 2;
        const impulse = 8.8 * strength * grip * s.sensitivity;
        s.driftX += pushX * impulse;
        s.driftY += pushY * impulse;
      }
      if (Math.max(Math.abs(s.dx), Math.abs(s.dy), Math.abs(s.driftX), Math.abs(s.driftY)) < 0.08) {
        s.dx = s.dy = s.driftX = s.driftY = 0;
        moving.delete(i);
      }
      positions[i * stride] = s.dx;
      positions[i * stride + 1] = s.dy;
    }
    tipAnchors.forEach((anchor, i) => {
      const flare = stars[i];
      positions[i * 2] = flare.dx = anchor.dx;
      positions[i * 2 + 1] = flare.dy = anchor.dy;
    });
    pushX = pushY = 0;
    return changed;
  }

  function draw(now: number) {
    frame = 0;
    if (lost || scrollY >= height) return;
    if (!motion.matches && now < next - 0.5) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const time = motion.matches ? 0 : (now - start) / 1000;
    const reveal = motion.matches ? 1 : Math.min(1, time / 3.5);
    if (reveal < 1 || skyLayer.style.getPropertyValue("--light") !== "200%") {
      skyLayer.style.setProperty("--light", reveal * 200 + "%");
    }
    const progress = motion.matches || !homeFace ? 0 : Math.max(0, scrollY / height);
    if (island) {
      if (siri && !motion.matches) {
        if (now >= nextBeat) {
          nextBeat = now + beatIntervals[beat];
          beat = (beat + 1) % beatIntervals.length;
          beatStart = now;
        }
        const age = (now - beatStart) / 1000;
        pulse = age < 0.06 ? pulse + (1 - pulse) * (age / 0.06) : Math.exp(-4 * (age - 0.06));
      } else {
        pulse = 0;
      }
      const blend = motion.matches ? 1 : 1 - Math.exp(-Math.min(now - last, 100) / 95);
      expansion += (Number(expanded) - expansion) * blend;
      orb += (Number(siri) - orb) * blend;
      if (orb < 0.001 && !siri) orb = 0;
    }
    const first = island ? 0 : 1;
    streams.forEach((move, i) => {
      const star = stars[i + first];
      move(time, star);
      if (pushX || pushY) moving.add(i + first);
    });
    while (wave.length && wave[wave.length - 1].at <= now) {
      const { index, vx, vy } = wave.pop()!;
      stars[index].driftX += vx;
      stars[index].driftY += vy;
      moving.add(index);
    }
    const changed = !motion.matches && (moving.size > 0 || pushX !== 0 || pushY !== 0)
      && updateMotion(Math.min(now - last, 100) / 1000);
    // WebGL keeps the original center in its fixed buffer.
    streams.forEach((_, i) => {
      const index = i + first;
      const star = stars[index];
      positions[2 * index] = star.x - width / 2 + star.dx;
      positions[2 * index + 1] = star.y - (island ? height * 0.4 : stars[0].y) + star.dy;
    });
    // Offset the displayed stars without changing their pointer physics.
    if (missing) {
      const tick = Math.floor(time * 10);
      const tear = size * (0.13 + 0.045 * Math.sin(tick * 1.7));
      const jump = tick % 23 < 2 ? .085 : .026;
      for (let i = 0; i < digitCount; i++) {
        const star = stars[i];
        const row = star.y - height / 2;
        let shift = 0;
        if (!motion.matches) {
          if (Math.abs(row - size * .09 * Math.sin(tick * .43)) < size * .009) shift = size * jump;
          else if (Math.abs(row + tear * .52) < size * .005) shift = -size * jump * 1.6;
          else if (Math.abs((row + tick * 7) % 73) < 4) shift = 14 * Math.sin(tick);
        }
        positions[i * 2] = star.dx + shift;
      }
    }
    scene?.animate?.(now, positions);
    renderer.draw(time, reveal, progress, positions, !!scene?.animate || missing || changed || streams.length > 0);
    last = now;
    if (!motion.matches && progress < 1) {
      const fps = reveal < 1 || now < activeUntil ? 60 : 30;
      const interval = 1000 / fps;
      next = next && now - next < interval ? next + interval : now + interval;
      frame = requestAnimationFrame(draw);
    }
  }

  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    lost = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    renderer = createRenderer(canvas, palette, stride);
    lost = false;
    resize();
    refresh();
  });

  function setIslandColors() {
    originalStars.forEach(({ image, radius, brightness }, i) => {
      stars[i].image = siri ? orbImages[i] : image;
      stars[i].radius = siri ? Math.min(3.2, radius * 0.82) : radius;
      stars[i].brightness = siri ? orbBrightness[i] : brightness;
      // Restore the fixed buffer origin before uploading the new textures.
      stars[i].x = width / 2;
      stars[i].y = height * 0.4;
    });
    renderer.resize(stars, width, height);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    // Keep the full resolution on small screens and cap high-DPI desktop fill cost.
    const maxScale = homeFace ? Math.max(1, Math.sqrt(4_000_000 / (width * height))) : 1.5;
    const scale = Math.min(devicePixelRatio, 2, maxScale);
    canvas.width = width * scale;
    canvas.height = height * scale;
    const compact = (shape === "face" && !homeFace) || shape === "circle" || vsq || ["anytype", "question"].includes(canvas.dataset.shape ?? "");
    size = island ? Math.min(width * 0.83, height * 1.04) : compact ? Math.min(width * 0.72, height * 0.53) : Math.min(width * 0.89, height * (shape === "horizon" ? 0.50 : 0.70), 740);
    const count = !shape ? 0 : island ? Math.round(size ** 2 / 38) : shape === "horizon" ? Math.min(12000, Math.round(width * height / 95)) : Math.round(size ** 2 / (compact ? 23 : shape === "face" ? 32 : 40));
    const sky = Math.min(12000, Math.round(width * height / 155)) * (scene?.skyDensity ?? (vsq ? 0.65 : 1));
    stars = [];
    scene?.layout(stars, width, height, (x, y) => {
      const star = makeStar(null, width, height, size, stars.length, null, false);
      star.x = x;
      star.y = y;
      star.delay = .48 * x / width + star.depth * .24;
      star.sensitivity *= 12;
      star.brightness = .6 + .4 * Math.random();
      star.radius *= 1.65;
      stars.push(star);
      return star;
    });
    animatedCount = scene?.animate ? stars.length : 0;
    for (let i = 0; i < count + sky; i++) {
      const star = makeStar(i < count ? shape : null, width, height, size, i, galaxy, vsq);
      scene?.background?.(star, width, height);
      stars.push(star);
    }
    if (missing) {
      digitCount = count;
      galaxyLayout(width, height, size, samples).forEach(position => {
        if (!position) return;
        const { x, y, radius } = position;
        const tint = position.kind === "two-arm" ? galaxyColors[0]
          : position.kind === "disk" ? galaxyColors[1] : position.kind === "ring" ? galaxyColors[2] : undefined;
        addGalaxy(stars, width, height, x, y, radius, position, tint);
      });
    }
    if (compact && shape !== "circle") {
      for (let i = 0; i < count; i++) stars[i].y -= height * 0.1;
    }
    tipAnchors.length = 0;
    if (island) {
      orbBrightness.length = orbImages.length = 0;
      streams = Array.from({ length: count }, islandStream);
    } else if (shape === "circle" || shape === "horizon") {
      streams = Array.from({ length: count - 1 }, shape === "horizon" ? horizonStream : circleStream);
    } else if (shape && shape !== "face" && shape.tips.length && count > shape.tips.length) {
      // Follow the nearest star in the digit, excluding the background and both flares.
      const digits = stars.slice(shape.tips.length, count);
      shape.tips.forEach((_, i) => {
        const flare = stars[i];
        const distance = (s: Star) => (s.x - flare.x) ** 2 + (s.y - flare.y) ** 2;
        const anchor = digits.reduce((a, b) => distance(a) < distance(b) ? a : b);
        tipAnchors.push(anchor);
        flare.depth = anchor.depth;
        flare.frequency = anchor.frequency;
        flare.drift = anchor.drift;
        flare.phase = anchor.phase;
        flare.delay = anchor.delay;
      });
    }
    moving.clear();
    wave.length = 0;
    positions = new Float32Array(stars.length * stride);
    if (stride === 4) for (let i = 3; i < positions.length; i += stride) positions[i] = 1;
    columns = Math.ceil(width / reach);
    cells.clear();
    stars.forEach((star, i) => {
      if (monochrome || red) star.image = palette[sprites.indexOf(star.image)];
      if (i < animatedCount || i < tipAnchors.length) return;
      if (i < count && (island || (streams.length && i > 0))) return;
      const key = Math.floor(star.y / reach) * columns + Math.floor(star.x / reach);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push(i);
    });
    if (island) {
      originalStars = stars.slice(0, count).map(({ image, radius, brightness }) => ({ image, radius, brightness }));
      setIslandColors();
    } else {
      renderer.resize(stars, width, height);
    }
    refresh();
  }
  new ResizeObserver(() => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
  }).observe(canvas);

  let lastPointerX = Infinity, lastPointerY = Infinity;
  let touchPointer: number | null = null;
  let touchTravel = 0;
  let down: PointerEvent | null = null;
  let pendingClick = 0;
  let lastTap: PointerEvent | null = null;

  function movePointer(event: PointerEvent, tap = false) {
    if (motion.matches) return;
    const now = performance.now();
    if (now > activeUntil) next = Math.min(next, last + 1000 / 60);
    activeUntil = now + 750;
    dragMultiplier = event.pointerType === "mouse" && (event.buttons & 1) ? 1.15 : 1;
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    if (Number.isFinite(lastPointerX)) {
      const dx = mouseX - lastPointerX, dy = mouseY - lastPointerY;
      pushX += dx;
      pushY += dy;
      if (touchPointer === event.pointerId) touchTravel += Math.hypot(dx, dy);
    }
    if (tap && touchTravel < 6) pushY -= 14;
    lastPointerX = mouseX;
    lastPointerY = mouseY;
  }

  function resetPointer() {
    // Preserve the last position until draw consumes the queued impulse.
    lastPointerX = lastPointerY = Infinity;
  }

  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) {
      down = lastTap = null;
      return;
    }
    down = event;
    if (event.pointerType === "mouse") return;
    touchPointer = event.pointerId;
    touchTravel = 0;
    resetPointer();
    movePointer(event);
  });
  canvas.addEventListener("pointermove", event => {
    if (down?.pointerId === event.pointerId &&
        Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) > 10) {
      down = lastTap = null;
    }
    if (event.pointerType === "mouse" || event.pointerId === touchPointer) movePointer(event);
  });
  canvas.addEventListener("pointerup", event => {
    let doubleTap = false;
    if (down?.pointerId === event.pointerId && event.timeStamp - down.timeStamp < 350 &&
        (island || !motion.matches)) {
      doubleTap = lastTap?.pointerType === event.pointerType && event.timeStamp - lastTap.timeStamp < 350 &&
        Math.hypot(event.clientX - lastTap.clientX, event.clientY - lastTap.clientY) < 28;
      if (island) {
        if (doubleTap) {
          clearTimeout(pendingClick);
          siri = !siri;
          nextBeat = beat = 0;
          setIslandColors();
          activeUntil = performance.now() + 750;
          refresh();
        } else if (!siri) {
          pendingClick = window.setTimeout(() => {
            expanded = !expanded;
            activeUntil = performance.now() + 750;
            refresh();
          }, 350);
        }
      } else if (doubleTap) {
        if (scene?.doubleTap) {
          scene.doubleTap();
          activeUntil = performance.now() + 1500;
        } else if (!scene?.animate) {
          const rect = canvas.getBoundingClientRect();
          shockwave(event.clientX - rect.left, event.clientY - rect.top);
        }
      }
      lastTap = doubleTap ? null : event;
    }
    down = null;
    if (event.pointerId !== touchPointer) return;
    movePointer(event, !doubleTap);
    touchPointer = null;
    resetPointer();
  });
  canvas.addEventListener("pointercancel", event => {
    down = lastTap = null;
    if (event.pointerId !== touchPointer) return;
    touchPointer = null;
    pushX = pushY = 0;
    resetPointer();
  });
  canvas.addEventListener("pointerleave", event => {
    if (event.pointerType === "mouse") resetPointer();
  });

  motion.addEventListener("change", refresh);
  window.addEventListener("scroll", () => {
    if (homeFace) activeUntil = performance.now() + 200;
    refresh();
  });
  return { refresh(duration = 0) {
    activeUntil = performance.now() + duration;
    refresh();
  } };
}
