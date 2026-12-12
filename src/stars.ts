// Coordinates in the supplied logo, normalized to a 3200px square.
function insideFace(x: number, y: number) {
  const side = Math.abs(x);
  if (y < 1350) return Math.hypot(side - 785, y - 916) < 370;
  // Distance to the lower semicircle, including the two rounded ends.
  const radius = y < 1800 ? side : Math.hypot(side, y - 1800);
  return Math.hypot(radius - 770, Math.min(0, y - 1800)) < 324;
}

function makeStar(face: boolean, width: number, height: number, size: number) {
  let x = Math.random() * width;
  let y = Math.random() * height;
  if (face) {
    do {
      x = Math.random() * 2320 - 1160;
      y = Math.random() * 2400 + 530;
    } while (!insideFace(x, y));
    x = width / 2 + x * size / 2400;
    y = height / 2 + (y - 1720) * size / 2400;
  }

  const angle = Math.atan2(y - height / 2, x - width / 2) + Math.random() - 0.5;
  const speed = Math.hypot(width, height) * (0.65 + Math.random());
  return {
    x, y, dx: 0, dy: 0,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    phase: Math.random() * Math.PI * 2,
    depth: Math.random(),
    brightness: face ? 1 : 0.48,
  };
}

export function startStars(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ctx = context;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0, height = 0;
  let stars: ReturnType<typeof makeStar>[] = [];
  let mouseX = Infinity, mouseY = Infinity;
  let frame = 0, last = 0;
  let burst: number | null = null;
  let released = scrollY > 0;
  let previousY = scrollY;

  function refresh() {
    canvas.style.opacity = String(Math.max(0, 1 - scrollY / height));
    if (!frame && scrollY < height) frame = requestAnimationFrame(draw);
  }

  function draw(now: number) {
    frame = 0;
    const time = motion.matches ? 0 : now / 1000;
    const progress = motion.matches ? 0 : burst === null
      ? Math.max(0, scrollY / height)
      : Math.max(0, (now - burst) / 1000);
    const blend = 1 - Math.exp(-Math.min(now - last, 50) / 75);
    last = now;
    ctx.clearRect(0, 0, width, height);
    if (progress >= 1 || scrollY >= height) return;

    const radius = Math.min(110, width * 0.17);
    for (const star of stars) {
      const { phase, depth } = star;
      const wave = time * (0.6 + depth) + phase;
      const dx = star.x - mouseX, dy = star.y - mouseY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const force = distance < radius && !motion.matches
        ? (1 - distance / radius) ** 2 * radius * (0.4 + depth) / Math.max(distance, 1)
        : 0;
      star.dx += ((force ? dx * force : 0) - star.dx) * blend;
      star.dy += ((force ? dy * force : 0) - star.dy) * blend;

      const travel = Math.max(0, progress - depth * 0.13) ** 2 * 1.7;
      const x = star.x + star.dx + 1.8 * Math.cos(wave) + travel * star.vx;
      const y = star.y + star.dy + 1.8 * Math.sin(wave) + travel * star.vy;
      const size = 0.7 + 1.65 * depth ** 4;
      ctx.globalAlpha = star.brightness * (0.7 + 0.3 * Math.sin(wave * 2))
        * Math.min(1, (1 - progress) * 4);
      ctx.fillRect(x, y, size, size);
    }
    if (!motion.matches) frame = requestAnimationFrame(draw);
  }

  new ResizeObserver(() => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.scale(scale, scale);
    ctx.fillStyle = "white";
    const size = Math.min(width * 0.62, height * 0.46, 490);
    const count = Math.round(size ** 2 / 25);
    const sky = Math.min(2200, Math.round(width * height / 850));
    stars = Array.from({ length: count + sky }, (_, i) => makeStar(i < count, width, height, size));
    refresh();
  }).observe(canvas);

  canvas.addEventListener("pointermove", e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  });
  canvas.addEventListener("pointerleave", () => { mouseX = mouseY = Infinity; });

  function disperse(event: Event) {
    if (released || scrollY > 0 || motion.matches || !event.cancelable) return;
    event.preventDefault();
    if (burst !== null) return;
    burst = performance.now();
    refresh();
    setTimeout(() => {
      released = true;
      window.scrollTo({ top: height, behavior: motion.matches ? "instant" : "smooth" });
    }, 1000);
  }

  window.addEventListener("wheel", e => {
    if (e.deltaY > 0 && !e.ctrlKey) disperse(e);
  }, { passive: false });
  let touchY = 0;
  window.addEventListener("touchstart", e => { touchY = e.touches[0].clientY; });
  window.addEventListener("touchmove", e => {
    if (e.touches.length === 1 && e.touches[0].clientY < touchY) disperse(e);
  }, { passive: false });
  window.addEventListener("keydown", e => {
    if (!e.shiftKey && ["ArrowDown", "PageDown", " "].includes(e.key)) disperse(e);
  });
  window.addEventListener("scroll", () => {
    if (released && scrollY < previousY) burst = null;
    if (scrollY <= 0) released = false;
    previousY = scrollY;
    refresh();
  });
  motion.addEventListener("change", refresh);
}
