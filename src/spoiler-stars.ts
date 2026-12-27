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
  clip?: { left: number; right: number; top: number; bottom: number; opacity: number; coveredFrom: number; fadeStart: number; fadeWidth: number; shade: number };
  element: HTMLElement;
  content: HTMLElement | null;
  state: SpoilerState;
  particles: Particle[];
  rects: Rect[];
  startedAt: number;
  finishedAt: number;
};

const instances = new Map<HTMLElement, Spoiler>();
const sizeObserver = new ResizeObserver(entries => {
  if (!entries.some(entry => entry.target === document.body || (entry.target instanceof HTMLElement && instances.has(entry.target)))) return;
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
let originX = 0;
let originY = 0;
let frame = 0;
let lastRender = 0;
let positionsDirty = true;
let scrollActiveUntil = 0;
let resizePending = false;
let started = false;
let spoilerId = 0;
let motion: MediaQueryList;
const canvasMargin = 128;

function measure(element: HTMLElement): Rect[] {
  if (element.closest("news-stack") && getComputedStyle(element).visibility !== "visible") return [];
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
  // Clamped summaries still lay out the lines they cut off.
  const summary = element.closest(".news-summary")?.getBoundingClientRect();
  if (summary) boxes = boxes.filter(rect => (rect.top + rect.bottom) / 2 < summary.bottom);
  const rects = boxes.filter(rect => rect.width > 1 && rect.height > 1).map(rect => {
    const x = Math.round(rect.left + scrollX - 2);
    const y = Math.round(rect.top + scrollY - 2);
    const rectWidth = Math.round(rect.width + 4);
    const rectHeight = Math.round(rect.height + 4);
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
  // The shared canvas sits above the stack, so clip stars to the exposed card.
  const card = instance.element.closest("news-stack article");
  if (card && instance.rects.length) {
    const box = (instance.element.closest(".news-summary, .news-text") ?? card).getBoundingClientRect();
    const stack = card.parentElement!.getBoundingClientRect();
    const slot = (stack.width - card.getBoundingClientRect().width) / 2;
    const frontLeft = stack.left + slot;
    let left = box.left;
    let right = box.right;
    let opacity = 1;
    let coveredFrom = Infinity;
    let shade = 0;
    let fadeStart = 0;
    let fadeWidth = 0;
    const progress = transitionCards?.slide.effect?.getComputedTiming().progress;
    if (transitionCards && progress != null && transitionCards.face.parentElement === card.parentElement) {
      const { face, base } = transitionCards;
      const moving = face.getBoundingClientRect();
      if (base.dataset.side === "front") {
        if (card === base) opacity = 1 - progress;
        if (card === face) {
          coveredFrom = scrollX + frontLeft;
          shade = 1 - progress;
        }
      } else if (card === face) {
        // Match the opaque and transparent stops on the moving 200% gradient.
        fadeStart = scrollX + moving.left + (.5 - progress) * moving.width;
        fadeWidth = moving.width / 2;
      } else if (card === base) {
        left = Math.max(left, moving.right);
      } else {
        right = Math.min(right, moving.left);
        shade = 1;
      }
    } else if (card.matches('[data-side="left"]')) {
      right = Math.min(right, frontLeft);
      shade = 1;
    }
    instance.clip = {
      left: scrollX + left, right: scrollX + right,
      top: scrollY + box.top, bottom: scrollY + box.bottom,
      opacity, coveredFrom, shade, fadeStart, fadeWidth,
    };
  }
  positionsDirty = true;
}

function bounds(rects: Rect[]) {
  const left = Math.min(...rects.map(rect => rect.x));
  const right = Math.max(...rects.map(rect => rect.x + rect.width));
  const top = Math.min(...rects.map(rect => rect.y));
  const bottom = Math.max(...rects.map(rect => rect.y + rect.height));
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top };
}

function particleCount(rects: Rect[]) {
  const area = rects.reduce((total, rect) => total + rect.area, 0);
  return Math.max(18, Math.min(20000, Math.round(area / 18)));
}

function particleStar(): Star {
  const depth = 0.08 + Math.random() * 0.42;
  const tint = Math.random();
  return {
    image: tint < 0.58 ? starSprites[1] : tint < 0.82 ? starSprites[0] : tint < 0.94 ? starSprites[4] : starSprites[2],
    part: null,
    radius: 1.25 + Math.random() * 1.9 + Math.random() ** 18 * 2.4,
    x: 0, y: 0, dx: 0, dy: 0,
    driftX: 0, driftY: 0,
    returnRate: 1.5,
    decayRate: 3,
    travelScale: 1,
    frequency: 0.22 + depth * 0.28,
    drift: 2 + depth * 5,
    delay: 0,
    sensitivity: 0,
    vx: 0,
    vy: 0,
    phase: Math.random() * Math.PI * 2,
    depth,
    brightness: 0.66 + Math.random() * 0.34,
  };
}

function chooseRect(rects: Rect[], particleIndex: number) {
  // Keep each star at the same fraction of the text when it wraps again.
  let choice = radicalInverse(particleIndex + 1, 5) * rects.reduce((total, rect) => total + rect.area, 0);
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
    star: particleStar(),
    rect: chooseRect(owner.rects, index),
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
  return [rect.x - originX + particle.u * rect.width, rect.y - originY + particle.v * rect.height];
}

function prepareOutward(particle: Particle, area: ReturnType<typeof bounds>) {
  const [x, y] = targetPosition(particle);
  const centerX = area.x - originX;
  const centerY = area.y - originY;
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
  const count = particleCount(instance.rects);
  // Keep the existing stars and their animation phases when the layout changes.
  if (instance.particles.length > count) instance.particles.length = count;
  while (instance.particles.length < count) {
    instance.particles.push(makeParticle(instance, instance.particles.length, count));
  }
}

function syncParticles() {
  particles.length = 0;
  stars.length = 0;
  for (const instance of instances.values()) {
    particles.push(...instance.particles);
    for (const particle of instance.particles) stars.push(particle.star);
  }
  positionsDirty = true;
  positions = new Float32Array(particles.length * 4);
  renderer?.resize(stars, width, height);
}

function moveCanvas() {
  if (!canvas) return false;
  const x = scrollX - canvasMargin;
  const y = scrollY - canvasMargin;
  if (x === originX && y === originY) return false;
  positionsDirty = true;
  originX = x;
  originY = y;
  canvas.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  return true;
}

function resizeCanvas() {
  if (!canvas || !renderer) return;
  width = Math.max(1, innerWidth + canvasMargin * 2);
  height = Math.max(1, innerHeight + canvasMargin * 2);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const scale = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  renderer.resize(stars, width, height);
  moveCanvas();
  measureAll();
}

function queueResize() {
  resizePending = true;
  schedule();
}

function ensureRenderer() {
  if (renderer) return;
  canvas = document.createElement("canvas");
  canvas.className = "md-spoiler-stars";
  canvas.setAttribute("aria-hidden", "true");
  const layer = document.createElement("div");
  layer.className = "md-spoiler-star-layer";
  layer.append(canvas);
  document.body.append(layer);
  renderer = createRenderer(canvas, starSprites, 4);
  canvas.addEventListener("webglcontextlost", event => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => {
    renderer = createRenderer(canvas!, starSprites, 4);
    resizeCanvas();
    schedule();
  });
  resizeCanvas();
  addEventListener("resize", queueResize);
  visualViewport?.addEventListener("resize", queueResize);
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

function measureAll(force = false) {
  let changed = false;
  for (const instance of instances.values()) {
    const previous = instance.rects;
    updateMeasurement(instance);
    if (!instance.rects.length && instance.element.closest("news-stack")) {
      if (instance.particles.length) {
        instance.particles = [];
        changed = true;
      }
      instance.state = instance.element.classList.contains("is-open") ? "shown" : "hidden";
      continue;
    }
    if (instance.rects.length && (previous.length !== instance.rects.length ||
        instance.rects.some((rect, i) => rect.area !== previous[i].area))) {
      instance.particles.forEach((particle, i) => particle.rect = chooseRect(instance.rects, i));
    }
    if (instance.state !== "hidden") continue;
    const desired = particleCount(instance.rects);
    const current = instance.particles.length;
    const rebuild = instance.rects.length > 0 && (force || desired > current * 1.18 + 4 || desired < current * 0.78);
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

  const area = bounds(instance.rects);
  for (const particle of instance.particles) {
    prepareOutward(particle, area);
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
      for (const particle of instance.particles) {
        particle.currentX = particle.currentY = 0;
        particle.currentAlpha = 1;
      }
    }
    changed = true;
  }
  if (changed) syncParticles();
}

function writePositions(now: number) {
  for (let index = 0; index < particles.length; index += 1) {
    const particle = particles[index];
    const owner = particle.owner;
    const [targetX, targetY] = targetPosition(particle);
    let x = targetX;
    let y = targetY;
    let alpha = owner.state === "hidden" ? 1 : 0;

    if (owner.state === "revealing" || owner.state === "hiding") {
      const elapsed = now - owner.startedAt - particle.delay;
      const amount = Math.min(1, Math.max(0, elapsed / particle.duration));
      const ease = amount < 0.5 ? 4 * amount ** 3 : 1 - ((-2 * amount + 2) ** 3) / 2;
      const arc = Math.sin(amount * Math.PI) * particle.arc;
      const offsetX = particle.fromX + (particle.toX - particle.fromX) * ease;
      const offsetY = particle.fromY + (particle.toY - particle.fromY) * ease;
      x = targetX + offsetX + particle.arcX * arc;
      y = targetY + offsetY + particle.arcY * arc;
      alpha = particle.fromAlpha + (particle.toAlpha - particle.fromAlpha) * ease;
      particle.currentX = offsetX + particle.arcX * arc;
      particle.currentY = offsetY + particle.arcY * arc;
      particle.currentAlpha = alpha;
    } else if (owner.state === "hidden") {
      particle.currentX = particle.currentY = 0;
      particle.currentAlpha = 1;
    }

    const clip = owner.clip;
    if (clip) {
      alpha *= clip.opacity;
      const px = x + originX, py = y + originY;
      if (px < clip.left || px > clip.right || py < clip.top || py > clip.bottom) alpha = 0;
      else if (clip.fadeWidth) alpha *= Math.max(0, Math.min(1, (px - clip.fadeStart) / clip.fadeWidth));
      else if (clip.shade) {
        const edge = Math.min(clip.right, clip.coveredFrom);
        const faded = .86 * Math.max(0, edge - px) / Math.max(1, edge - clip.left);
        if (px >= clip.coveredFrom) alpha *= 1 - clip.shade;
        alpha *= 1 - clip.shade + clip.shade * faded;
      }
    }
    const offset = index * 4;
    positions[offset] = x;
    positions[offset + 1] = y;
    positions[offset + 2] = 0;
    positions[offset + 3] = alpha;
  }
}

function particlesVisible() {
  const viewportWidth = width - canvasMargin * 2;
  const viewportHeight = height - canvasMargin * 2;
  for (const instance of instances.values()) {
    if (!instance.particles.length) continue;
    if (instance.rects.some(rect => {
      const x = rect.x - scrollX;
      const y = rect.y - scrollY;
      return x + rect.width > -100 && x < viewportWidth + 100 && y + rect.height > -100 && y < viewportHeight + 100;
    })) return true;
  }
  return false;
}

type CardTransition = { face: HTMLElement; base: HTMLElement; slide: Animation };
let transitionCards: CardTransition | undefined;
let cardAnimations: Animation[] = [];
function render(now: number) {
  frame = 0;
  if (!renderer) {
    lastRender = 0;
    return;
  }
  // Resizing clears the canvas. Redraw it in the same frame, even at reduced motion.
  if (resizePending) {
    resizePending = false;
    resizeCanvas();
    lastRender = 0;
  }
  if (moveCanvas()) scrollActiveUntil = now + 160;
  if (cardAnimations.length) {
    measureAll();
    lastRender = 0;
  }
  if (!particles.length || !particlesVisible()) {
    renderer.draw(0, 1, 1, positions, false);
    lastRender = 0;
    if (cardAnimations.length) frame = requestAnimationFrame(render);
    return;
  }

  const interval = motion.matches ? 100 : now < scrollActiveUntil ? 0 : 32;
  if (!lastRender || now - lastRender >= interval) {
    finishTransitions(now);
    // The shader animates idle stars without new offsets.
    let changed = positionsDirty;
    for (const instance of instances.values()) {
      if (instance.state === "revealing" || instance.state === "hiding") {
        changed = true;
        break;
      }
    }
    if (changed) writePositions(now);
    positionsDirty = false;
    renderer.draw(motion.matches ? 0 : now / 1000, 1, 0, positions, changed);
    lastRender = now;
  }

  if (cardAnimations.length || (particles.length && !motion.matches)) frame = requestAnimationFrame(render);
  else lastRender = 0;
}

function schedule() {
  if (!frame && renderer) frame = requestAnimationFrame(render);
}

function register(element: HTMLElement) {
  if (instances.has(element)) return;
  const instance: Spoiler = {
    element,
    content: element.querySelector<HTMLElement>(":scope > .md-spoiler-content"),
    state: element.querySelector(":scope > .md-spoiler-toggle")?.getAttribute("aria-expanded") === "true" ? "shown" : "hidden",
    particles: [],
    rects: [],
    startedAt: 0,
    finishedAt: 0,
  };
  instances.set(element, instance);
  sizeObserver.observe(element);
  sizeObserver.observe(document.body);
  if (instance.content) {
    instance.content.id ||= `md-spoiler-content-${++spoilerId}`;
    element.querySelector(":scope > .md-spoiler-toggle")?.setAttribute("aria-controls", instance.content.id);
  }
  updateAccess(instance);
}

function unregisterDisconnected() {
  let changed = false;
  for (const [element, instance] of instances) {
    if (element.isConnected) continue;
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

export function refreshSpoilers(cycle?: Animation[], cards?: CardTransition) {
  if (cycle) {
    transitionCards = cards;
    cardAnimations = cycle;
    // A cancelled slide can settle after the next one has already started.
    Promise.allSettled(cycle.map(animation => animation.finished)).then(() => {
      if (cardAnimations !== cycle) return;
      transitionCards = undefined;
      cardAnimations = [];
      lastRender = 0;
      refreshSpoilers();
    });
  }
  if (!instances.size) return;
  measureAll();
  schedule();
}

export function startSpoilers() {
  if (started) return;
  started = true;
  motion = matchMedia("(prefers-reduced-motion: reduce)");
  scan(document);
  if (instances.size) {
    ensureRenderer();
    schedule();
  }
  document.addEventListener("load", event => {
    if (instances.size && event.target instanceof HTMLImageElement) {
      measureAll();
      schedule();
    }
  }, true);
  document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;
    const element = event.target.closest<HTMLElement>(".md-spoiler");
    if (!element) return;
    const instance = instances.get(element);
    if (!instance) return;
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
    if (instances.size) ensureRenderer();
    for (const instance of instances.values()) updateAccess(instance);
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
