import { createRenderer } from "./star-renderer";
import { starSprites, type Star } from "./stars";

type SpoilerState = "hidden" | "revealing" | "shown" | "hiding";
type Rect = { x: number; y: number; width: number; height: number; area: number };

type Particle = {
  owner: Spoiler;
  star: Star;
  rect: number;
  u: number;
  v: number;
  outX: number;
  outY: number;
  arcX: number;
  arcY: number;
  arc: number;
  distance: number;
  delay: number;
  duration: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  fromAlpha: number;
  toAlpha: number;
  currentX: number;
  currentY: number;
  currentAlpha: number;
};

type Spoiler = {
  element: HTMLElement;
  content: HTMLElement | null;
  state: SpoilerState;
  particles: Particle[];
  rects: Rect[];
  scale: number;
  startedAt: number;
  finishedAt: number;
  media: boolean;
  pointers: Map<number, PointerTrack>;
  suppressClickUntil: number;
};

type PointerTrack = {
  x: number;
  y: number;
  instance?: Spoiler;
};

const instances = new Map<HTMLElement, Spoiler>();
const sizeObserver = new ResizeObserver(entries => {
  if (!entries.some(entry => entry.target instanceof HTMLElement && instances.has(entry.target))) return;
  measureAll();
  schedule();
});
const particles: Particle[] = [];
const stars: Star[] = [];
let positions = new Float32Array(0);
let canvas: HTMLCanvasElement | undefined;
let renderer: ReturnType<typeof createRenderer> | undefined;
let width = 0;
let height = 0;
let frame = 0;
let lastRender = 0;
let nextMeasure = 0;
let scrollActiveUntil = 0;
let started = false;
let spoilerId = 0;
let motion: MediaQueryList;
let lastMotion = 0;
let interactionActiveUntil = 0;
const pointerTracks = new Map<number, PointerTrack>();
const touchPeeks = new Map<number, { instance: Spoiler; at: number; travel: number }>();
const reach = 150;

function measure(element: HTMLElement): Rect[] {
  const content = element.querySelector(":scope > .md-spoiler-content");
  let boxes: DOMRect[] = [];
  if (content) {
    const range = document.createRange();
    range.selectNodeContents(content);
    boxes = [...range.getClientRects()];
    range.detach();
  }
  if (!boxes.length) boxes = [...element.getClientRects()];
  for (const media of element.querySelectorAll(":scope > .md-spoiler-content :is(img, video, iframe, .md-file, .video-player)")) {
    boxes.push(...media.getClientRects());
  }
  const rects = boxes.filter(rect => rect.width > 1 && rect.height > 1).map(rect => {
    const x = rect.left + scrollX - 2;
    const y = rect.top + scrollY - 2;
    const rectWidth = rect.width + 4;
    const rectHeight = rect.height + 4;
    return { x, y, width: rectWidth, height: rectHeight, area: rectWidth * rectHeight };
  });
  const contains = (outer: Rect, inner: Rect) =>
    outer.x <= inner.x + 0.5 && outer.y <= inner.y + 0.5 &&
    outer.x + outer.width >= inner.x + inner.width - 0.5 &&
    outer.y + outer.height >= inner.y + inner.height - 0.5;
  const result: Rect[] = [];
  for (const rect of rects) {
    if (result.some(other => contains(other, rect))) continue;
    for (let index = result.length - 1; index >= 0; index -= 1) {
      if (contains(rect, result[index])) result.splice(index, 1);
    }
    result.push(rect);
  }
  return result;
}

function updateMeasurement(instance: Spoiler) {
  instance.rects = measure(instance.element);
  const fontSize = Number.parseFloat(getComputedStyle(instance.element).fontSize) || 16;
  const textScale = Math.min(2.5, Math.max(0.65, fontSize / 16));
  const mediaScale = Math.min(1.5, Math.max(1, ...instance.rects.map(rect => rect.height / 120)));
  instance.scale = Math.max(textScale, mediaScale);
}

function bounds(rects: Rect[]) {
  const left = Math.min(...rects.map(rect => rect.x));
  const right = Math.max(...rects.map(rect => rect.x + rect.width));
  const top = Math.min(...rects.map(rect => rect.y));
  const bottom = Math.max(...rects.map(rect => rect.y + rect.height));
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top };
}

function particleCount(rects: Rect[], scale: number) {
  const area = rects.reduce((total, rect) => total + rect.area, 0);
  return Math.max(18, Math.min(3000, Math.round(area / (18 * scale * scale))));
}

function particleStar(scale: number): Star {
  const depth = 0.08 + Math.random() * 0.42;
  const tint = Math.random();
  const returnRate = 4.2 + depth * 1.2;
  const decayRate = returnRate * 2.15;
  return {
    image: tint < 0.58 ? starSprites[1] : tint < 0.82 ? starSprites[0] : tint < 0.94 ? starSprites[4] : starSprites[2],
    part: null,
    radius: (1.25 + Math.random() * 1.9 + Math.random() ** 18 * 2.4) * scale,
    x: 0, y: 0, dx: 0, dy: 0,
    driftX: 0, driftY: 0,
    returnRate,
    decayRate,
    travelScale: 1 / (decayRate - returnRate),
    frequency: 0.22 + depth * 0.28,
    drift: 2 + depth * 5,
    delay: 0,
    sensitivity: 0.58 + Math.random() * 0.34,
    vx: 0,
    vy: 0,
    phase: Math.random() * Math.PI * 2,
    depth,
    brightness: 0.66 + Math.random() * 0.34,
  };
}

function chooseRect(rects: Rect[]) {
  let choice = Math.random() * rects.reduce((total, rect) => total + rect.area, 0);
  for (let index = 0; index < rects.length; index += 1) {
    choice -= rects[index].area;
    if (choice <= 0) return index;
  }
  return 0;
}

function radicalInverse(index: number, base: number) {
  let result = 0;
  let fraction = 1 / base;
  while (index > 0) {
    result += fraction * (index % base);
    index = Math.floor(index / base);
    fraction /= base;
  }
  return result;
}

function makeParticle(owner: Spoiler, index: number, count: number): Particle {
  return {
    owner,
    star: particleStar(owner.scale),
    rect: chooseRect(owner.rects),
    u: (radicalInverse(index + 1, 2) + Math.random() / count) % 1,
    v: (radicalInverse(index + 1, 3) + Math.random() / count) % 1,
    outX: 0,
    outY: 0,
    arcX: 0,
    arcY: 0,
    arc: 5 + Math.random() * 13,
    distance: 0,
    delay: 0,
    duration: 0,
    fromX: 0,
    fromY: 0,
    toX: 0,
    toY: 0,
    fromAlpha: 1,
    toAlpha: 1,
    currentX: 0,
    currentY: 0,
    currentAlpha: 1,
  };
}

function targetPosition(particle: Particle): [number, number] {
  const rects = particle.owner.rects;
  if (!rects.length) return [-100, -100];
  const rect = rects[particle.rect % rects.length];
  return [rect.x - scrollX + particle.u * rect.width, rect.y - scrollY + particle.v * rect.height];
}

function prepareOutward(particle: Particle) {
  const [x, y] = targetPosition(particle);
  const area = bounds(particle.owner.rects);
  const centerX = area.x - scrollX;
  const centerY = area.y - scrollY;
  let xDirection = x - centerX + (Math.random() - 0.5) * area.width * 0.24;
  let yDirection = y - centerY + (Math.random() - 0.5) * Math.max(18, area.height) * 0.8;
  const length = Math.hypot(xDirection, yDirection);
  if (length < 0.01) {
    const angle = Math.random() * Math.PI * 2;
    xDirection = Math.cos(angle);
    yDirection = Math.sin(angle);
  } else {
    xDirection /= length;
    yDirection /= length;
  }
  particle.outX = xDirection;
  particle.outY = yDirection;
  particle.arcX = -yDirection;
  particle.arcY = xDirection;
  particle.distance = 22 + Math.random() * 42 + Math.min(30, area.width * 0.06);
}

function resetParticles(instance: Spoiler) {
  if (!instance.rects.length) {
    instance.particles = [];
    return;
  }
  const count = particleCount(instance.rects, instance.scale);
  instance.particles = Array.from({ length: count }, (_, index) => makeParticle(instance, index, count));
}

function syncParticles() {
  particles.length = 0;
  stars.length = 0;
  for (const instance of instances.values()) {
    particles.push(...instance.particles);
    for (const particle of instance.particles) stars.push(particle.star);
  }
  positions = new Float32Array(particles.length * 4);
  renderer?.resize(stars, width, height);
}

function resizeCanvas() {
  if (!canvas || !renderer) return;
  width = Math.max(1, innerWidth);
  height = Math.max(1, innerHeight);
  const scale = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  for (const instance of instances.values()) {
    updateMeasurement(instance);
    if (instance.state === "hidden") resetParticles(instance);
  }
  syncParticles();
}

function ensureRenderer() {
  if (renderer) return;
  canvas = document.createElement("canvas");
  canvas.className = "md-spoiler-stars";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  renderer = createRenderer(canvas, starSprites, 4);
  canvas.addEventListener("webglcontextlost", event => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => {
    renderer = createRenderer(canvas!, starSprites, 4);
    resizeCanvas();
    schedule();
  });
  resizeCanvas();
  addEventListener("resize", () => {
    resizeCanvas();
    schedule();
  });
  addEventListener("scroll", () => {
    scrollActiveUntil = performance.now() + 160;
    schedule();
  }, { passive: true });
}

function focusable(content: HTMLElement | null) {
  if (!content) return [];
  return [...content.querySelectorAll<HTMLElement>(
    "a[href], button, input, select, textarea, iframe, audio[controls], video[controls], [tabindex]"
  )];
}

function updateAccess(instance: Spoiler) {
  const open = instance.state === "shown" || instance.state === "revealing";
  const toggle = instance.element.querySelector(":scope > .md-spoiler-toggle");
  instance.element.classList.toggle("is-open", open);
  toggle?.setAttribute("aria-expanded", String(open));
  toggle?.setAttribute("aria-label", open ? "Hide spoiler" : "Show spoiler");
  instance.content?.setAttribute("aria-hidden", String(!open));
  updatePeek(instance);
  for (const element of focusable(instance.content)) {
    if (!open) {
      if (!element.hasAttribute("data-spoiler-tabindex")) {
        element.setAttribute("data-spoiler-tabindex", element.getAttribute("tabindex") ?? "");
      }
      element.tabIndex = -1;
    } else if (element.hasAttribute("data-spoiler-tabindex")) {
      const previous = element.getAttribute("data-spoiler-tabindex");
      if (previous) element.setAttribute("tabindex", previous);
      else element.removeAttribute("tabindex");
      element.removeAttribute("data-spoiler-tabindex");
    }
  }
}

function hasMedia(instance: Spoiler) {
  return Boolean(instance.content?.querySelector(":is(img, video, iframe, .video-player)"));
}

function interactiveMedia(instance: Spoiler) {
  return instance.media && (instance.state === "hidden" || instance.state === "hiding");
}

function updatePeek(instance: Spoiler) {
  const peeking = instance.media && instance.state === "hidden" && instance.pointers.size > 0;
  instance.element.classList.toggle("is-peeking", peeking);
}

function eventInstance(event: PointerEvent | MouseEvent) {
  if (!(event.target instanceof Element)) return;
  const element = event.target.closest<HTMLElement>(".md-spoiler");
  return element ? instances.get(element) : undefined;
}

function setTrackInstance(pointerId: number, track: PointerTrack, instance: Spoiler | undefined) {
  if (track.instance === instance) return;
  if (track.instance) {
    track.instance.pointers.delete(pointerId);
    updatePeek(track.instance);
  }
  track.instance = instance;
  if (instance?.media) instance.pointers.set(pointerId, track);
  if (instance) updatePeek(instance);
}

function brush(instance: Spoiler, x: number, y: number, pushX: number, pushY: number) {
  const stroke = Math.hypot(pushX, pushY);
  if (stroke < 0.01) return;
  const strength = Math.min(1, 90 / stroke);
  for (const particle of instance.particles) {
    const star = particle.star;
    const [baseX, baseY] = targetPosition(particle);
    const centerX = baseX + particle.currentX + star.dx;
    const centerY = baseY + particle.currentY + star.dy;
    const distance = Math.hypot(centerX - x, centerY - y);
    if (distance >= reach) continue;
    const grip = (1 - distance / reach) ** 2;
    const impulse = 8.8 * strength * grip * star.sensitivity;
    star.driftX += pushX * impulse;
    star.driftY += pushY * impulse;
  }
  interactionActiveUntil = performance.now() + 750;
  schedule();
}

function trackPointer(event: PointerEvent) {
  if (event.pointerType === "touch" && !event.isPrimary) return;
  let track = pointerTracks.get(event.pointerId);
  if (!track) {
    track = { x: event.clientX, y: event.clientY };
    pointerTracks.set(event.pointerId, track);
  }
  const instance = eventInstance(event);
  setTrackInstance(event.pointerId, track, instance);
  const pushX = event.clientX - track.x;
  const pushY = event.clientY - track.y;
  track.x = event.clientX;
  track.y = event.clientY;
  const peek = touchPeeks.get(event.pointerId);
  if (peek) peek.travel += Math.hypot(pushX, pushY);
  if (instance && interactiveMedia(instance) && !motion.matches) {
    brush(instance, event.clientX, event.clientY, pushX, pushY);
  } else if (instance?.media) {
    interactionActiveUntil = performance.now() + 750;
    schedule();
  }
}

function detachPointer(pointerId: number) {
  const track = pointerTracks.get(pointerId);
  if (!track) return;
  setTrackInstance(pointerId, track, undefined);
}

function releasePointer(event: PointerEvent) {
  const peek = touchPeeks.get(event.pointerId);
  touchPeeks.delete(event.pointerId);
  if (peek && (performance.now() - peek.at > 340 || peek.travel > 12)) {
    peek.instance.suppressClickUntil = performance.now() + 600;
  }
  if (event.pointerType === "mouse") return;
  detachPointer(event.pointerId);
  pointerTracks.delete(event.pointerId);
}

function updateInteractiveMotion(dt: number) {
  let moving = false;
  for (const instance of instances.values()) {
    const repel = interactiveMedia(instance) && instance.pointers.size > 0 && !motion.matches;
    for (const particle of instance.particles) {
      const star = particle.star;
      if (repel) {
        const [baseX, baseY] = targetPosition(particle);
        const centerX = baseX + particle.currentX + star.dx;
        const centerY = baseY + particle.currentY + star.dy;
        for (const pointer of instance.pointers.values()) {
          let awayX = centerX - pointer.x;
          let awayY = centerY - pointer.y;
          let distance = Math.hypot(awayX, awayY);
          if (distance >= reach) continue;
          if (distance < 0.01) {
            awayX = Math.cos(star.phase);
            awayY = Math.sin(star.phase);
            distance = 1;
          } else {
            awayX /= distance;
            awayY /= distance;
          }
          const grip = (1 - distance / reach) ** 2;
          const force = 1900 * grip * star.sensitivity * dt;
          star.driftX += awayX * force;
          star.driftY += awayY * force;
        }
      }
      if (!star.dx && !star.dy && !star.driftX && !star.driftY) continue;
      const recovery = Math.exp(-star.returnRate * dt);
      const decay = Math.exp(-star.decayRate * dt);
      const travel = (recovery - decay) * star.travelScale;
      star.dx = star.dx * recovery + star.driftX * travel;
      star.dy = star.dy * recovery + star.driftY * travel;
      star.driftX *= decay;
      star.driftY *= decay;
      if (Math.max(Math.abs(star.dx), Math.abs(star.dy), Math.abs(star.driftX), Math.abs(star.driftY)) < 0.08) {
        star.dx = star.dy = star.driftX = star.driftY = 0;
      } else {
        moving = true;
      }
    }
  }
  if (moving) interactionActiveUntil = performance.now() + 120;
  return moving;
}

function measureAll(force = false) {
  let changed = false;
  for (const instance of instances.values()) {
    updateMeasurement(instance);
    if (instance.state !== "hidden") continue;
    const desired = particleCount(instance.rects, instance.scale);
    const current = instance.particles.length;
    const rebuild = instance.rects.length > 0 && (force || desired > current + 8 || desired < current * 0.78);
    if (rebuild) {
      resetParticles(instance);
      changed = true;
    }
  }
  if (changed) syncParticles();
}

function transition(instance: Spoiler, opening: boolean, now: number) {
  if (!instance.rects.length) updateMeasurement(instance);
  if (!instance.particles.length) {
    resetParticles(instance);
    syncParticles();
  }

  for (const particle of instance.particles) {
    prepareOutward(particle);
    const hasCurrent = instance.state === "revealing" || instance.state === "hiding";
    particle.fromX = hasCurrent ? particle.currentX : opening ? 0 : particle.outX * particle.distance;
    particle.fromY = hasCurrent ? particle.currentY : opening ? 0 : particle.outY * particle.distance;
    particle.toX = opening ? particle.outX * particle.distance : 0;
    particle.toY = opening ? particle.outY * particle.distance : 0;
    particle.fromAlpha = hasCurrent ? particle.currentAlpha : opening ? 1 : 0;
    particle.toAlpha = opening ? 0 : 1;
    particle.delay = Math.random() * (opening ? 130 : 80);
    particle.duration = opening ? 650 + Math.random() * 220 : 500 + Math.random() * 160;
  }

  instance.state = opening ? "revealing" : "hiding";
  instance.startedAt = now;
  instance.finishedAt = now + (opening ? 1050 : 760);
  updateAccess(instance);
  schedule();
}

function clearSelection(instance: Spoiler) {
  const selection = getSelection();
  if (!selection || !instance.content) return;
  for (let index = selection.rangeCount - 1; index >= 0; index -= 1) {
    const range = selection.getRangeAt(index);
    if (range.intersectsNode(instance.content)) selection.removeRange(range);
  }
}

function toggle(instance: Spoiler) {
  const now = performance.now();
  const opening = instance.state === "hidden" || instance.state === "hiding";
  if (!opening) clearSelection(instance);
  if (motion.matches) {
    if (opening) {
      instance.state = "shown";
      instance.particles = [];
    } else {
      instance.state = "hidden";
      updateMeasurement(instance);
      resetParticles(instance);
      for (const particle of instance.particles) {
        particle.currentX = particle.currentY = 0;
        particle.currentAlpha = 1;
      }
    }
    updateAccess(instance);
    syncParticles();
    schedule();
    return;
  }
  transition(instance, instance.state === "hidden" || instance.state === "hiding", now);
}

function finishTransitions(now: number) {
  let changed = false;
  for (const instance of instances.values()) {
    if ((instance.state !== "revealing" && instance.state !== "hiding") || now < instance.finishedAt) continue;
    if (instance.state === "revealing") {
      instance.state = "shown";
      instance.particles = [];
    } else {
      instance.state = "hidden";
      updatePeek(instance);
      for (const particle of instance.particles) {
        particle.currentX = particle.currentY = 0;
        particle.currentAlpha = 1;
      }
    }
    changed = true;
  }
  if (changed) syncParticles();
}

function writePositions(time: number, now: number) {
  for (let index = 0; index < particles.length; index += 1) {
    const particle = particles[index];
    const owner = particle.owner;
    const [targetX, targetY] = targetPosition(particle);
    let x = targetX + particle.star.dx;
    let y = targetY + particle.star.dy;
    let alpha = owner.state === "hidden" ? 1 : 0;

    if (owner.state === "revealing" || owner.state === "hiding") {
      const elapsed = now - owner.startedAt - particle.delay;
      const amount = Math.min(1, Math.max(0, elapsed / particle.duration));
      const ease = amount < 0.5 ? 4 * amount ** 3 : 1 - ((-2 * amount + 2) ** 3) / 2;
      const arc = Math.sin(amount * Math.PI) * particle.arc;
      const offsetX = particle.fromX + (particle.toX - particle.fromX) * ease;
      const offsetY = particle.fromY + (particle.toY - particle.fromY) * ease;
      x = targetX + offsetX + particle.arcX * arc + particle.star.dx;
      y = targetY + offsetY + particle.arcY * arc + particle.star.dy;
      alpha = particle.fromAlpha + (particle.toAlpha - particle.fromAlpha) * ease;
      particle.currentX = offsetX + particle.arcX * arc;
      particle.currentY = offsetY + particle.arcY * arc;
      particle.currentAlpha = alpha;
    } else if (owner.state === "hidden") {
      particle.currentX = particle.currentY = 0;
      particle.currentAlpha = 1;
    }

    const offset = index * 4;
    positions[offset] = x;
    positions[offset + 1] = y;
    positions[offset + 2] = 0;
    positions[offset + 3] = alpha;
  }
}

function particlesVisible() {
  return particles.some(particle => particle.owner.rects.some(rect => {
    const x = rect.x - scrollX;
    const y = rect.y - scrollY;
    return x + rect.width > -100 && x < width + 100 && y + rect.height > -100 && y < height + 100;
  }));
}

function render(now: number) {
  frame = 0;
  if (!renderer) {
    lastRender = 0;
    return;
  }
  if (!particles.length || !particlesVisible()) {
    renderer.draw(0, 1, 0, new Float32Array(0), true);
    lastRender = 0;
    return;
  }

  const interval = motion.matches ? 100 : (now < scrollActiveUntil || now < interactionActiveUntil) ? 0 : 32;
  if (!lastRender || now - lastRender >= interval) {
    if (now >= nextMeasure) {
      measureAll();
      nextMeasure = now + 250;
    }
    finishTransitions(now);
    const dt = Math.min(0.05, Math.max(0, (now - (lastMotion || now)) / 1000));
    lastMotion = now;
    updateInteractiveMotion(dt);
    writePositions(motion.matches ? 0 : now / 1000, now);
    renderer.draw(motion.matches ? 0 : now / 1000, 1, 0, positions, true);
    lastRender = now;
  }

  if (particles.length && !motion.matches) frame = requestAnimationFrame(render);
  else lastRender = 0;
}

function schedule() {
  if (!frame && renderer && particles.length) frame = requestAnimationFrame(render);
}

function register(element: HTMLElement) {
  if (instances.has(element)) return;
  const instance: Spoiler = {
    element,
    content: element.querySelector<HTMLElement>(":scope > .md-spoiler-content"),
    state: element.querySelector(":scope > .md-spoiler-toggle")?.getAttribute("aria-expanded") === "true" ? "shown" : "hidden",
    particles: [],
    rects: [],
    scale: 1,
    startedAt: 0,
    finishedAt: 0,
    media: false,
    pointers: new Map(),
    suppressClickUntil: 0,
  };
  instance.media = hasMedia(instance);
  instances.set(element, instance);
  sizeObserver.observe(element);
  if (instance.content) {
    instance.content.id ||= `md-spoiler-content-${++spoilerId}`;
    element.querySelector(":scope > .md-spoiler-toggle")?.setAttribute("aria-controls", instance.content.id);
  }
  updateMeasurement(instance);
  if (instance.state === "hidden") resetParticles(instance);
  updateAccess(instance);
  ensureRenderer();
  syncParticles();
  measureAll();
  schedule();
}

function unregisterDisconnected() {
  let changed = false;
  for (const [element, instance] of instances) {
    if (element.isConnected) continue;
    for (const track of pointerTracks.values()) {
      if (track.instance === instance) track.instance = undefined;
    }
    instance.pointers.clear();
    instance.particles = [];
    sizeObserver.unobserve(element);
    instances.delete(element);
    changed = true;
  }
  if (changed) syncParticles();
}

function scan(root: ParentNode) {
  if (root instanceof HTMLElement && root.matches(".md-spoiler")) register(root);
  for (const element of root.querySelectorAll<HTMLElement>(".md-spoiler")) register(element);
}

function interactive(target: Element, spoiler: HTMLElement) {
  const control = target.closest("a[href], button, input, select, textarea, audio, video, iframe");
  return Boolean(control && control !== spoiler && spoiler.contains(control));
}

export function startSpoilers() {
  if (started) return;
  started = true;
  motion = matchMedia("(prefers-reduced-motion: reduce)");
  scan(document);
  document.addEventListener("pointerover", trackPointer, { passive: true });
  document.addEventListener("pointermove", trackPointer, { passive: true });
  document.addEventListener("pointerdown", event => {
    trackPointer(event);
    const instance = eventInstance(event);
    if (event.pointerType === "touch" && event.isPrimary && instance?.media && instance.state === "hidden") {
      touchPeeks.set(event.pointerId, { instance, at: performance.now(), travel: 0 });
    }
  }, { passive: true });
  document.addEventListener("pointerup", releasePointer, { passive: true });
  document.addEventListener("pointercancel", event => {
    touchPeeks.delete(event.pointerId);
    detachPointer(event.pointerId);
    pointerTracks.delete(event.pointerId);
  });
  document.addEventListener("pointerout", event => {
    if (event.relatedTarget) return;
    detachPointer(event.pointerId);
    if (event.pointerType !== "mouse") pointerTracks.delete(event.pointerId);
  });
  document.addEventListener("contextmenu", event => {
    const instance = eventInstance(event);
    if (instance && [...touchPeeks.values()].some(peek => peek.instance === instance)) event.preventDefault();
  });
  addEventListener("blur", () => {
    for (const pointerId of pointerTracks.keys()) detachPointer(pointerId);
    pointerTracks.clear();
    touchPeeks.clear();
  });
  document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;
    const element = event.target.closest<HTMLElement>(".md-spoiler");
    if (!element) return;
    const instance = instances.get(element);
    if (!instance) return;
    if (instance.suppressClickUntil > performance.now()) {
      instance.suppressClickUntil = 0;
      event.preventDefault();
      return;
    }
    const toggleButton = event.target.closest(".md-spoiler-toggle");
    if (!toggleButton && (instance.state === "shown" || instance.state === "revealing") && interactive(event.target, element)) return;
    event.preventDefault();
    toggle(instance);
  });
  new MutationObserver(records => {
    unregisterDisconnected();
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof HTMLElement || node instanceof DocumentFragment) scan(node);
      }
    }
    for (const instance of instances.values()) {
      instance.media = hasMedia(instance);
      updateAccess(instance);
    }
    measureAll();
    schedule();
  }).observe(document.body, { childList: true, subtree: true });
  motion.addEventListener("change", () => {
    measureAll(true);
    schedule();
  });
  document.fonts?.ready.then(() => {
    measureAll(true);
    schedule();
  });
}
