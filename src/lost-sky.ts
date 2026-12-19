import { starSprites } from "./stars";

export function drawSky(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const view = context;
  // Cache the dust and spiral arms so a fracture only needs a few slice copies.
  const sky = document.createElement("canvas");
  const pen = sky.getContext("2d")!;
  const random = Math.random;

  function galaxy(x: number, y: number, radius: number, tilt: number, flatness: number) {
    pen.save();
    pen.translate(x, y);
    pen.rotate(tilt);
    pen.scale(radius, radius * flatness);
    for (let i = 0; i < 30000; i++) {
      const r = random() ** 1.6;
      const scatter = (random() + random() + random() - 1.5);
      const angle = r * 5 + (i % 3) * Math.PI * 2 / 3 + scatter * (i % 2 ? .55 : 2);
      const size = .002 + random() ** 5 * .012;
      pen.globalAlpha = (1 - r) * .32;
      pen.fillStyle = r < .16 ? "#ffe4bc" : i % 4 ? "#559fee" : "#dcfaff";
      pen.fillRect(r * Math.cos(angle), r * Math.sin(angle), size, size);
    }
    pen.restore();
    pen.drawImage(starSprites[2], x - radius * .14, y - radius * .14, radius * .28, radius * .28);
  }

  function render() {
    const { clientWidth: w, clientHeight: h } = canvas;
    const scale = Math.min(devicePixelRatio, 2, 2560 / Math.max(w, h));
    sky.width = canvas.width = Math.round(w * scale);
    sky.height = canvas.height = Math.round(h * scale);
    pen.scale(scale, scale);
    pen.fillStyle = "#03070e";
    pen.fillRect(0, 0, w, h);
    pen.globalCompositeOperation = "lighter";
    const radius = Math.min(w * .43, h * .37);
    galaxy(w * .19, h * .19, radius, -.46, .48);
    galaxy(w * .84, h * .82, radius * .82, -.72, .68);
    for (let i = 0; i < w * h / 420; i++) {
      const x = random() * w;
      const y = random() * h;
      const bright = random() < .014;
      const size = bright ? 12 + random() * 32 : 1 + random() ** 3 * 6;
      const sprite = starSprites[Math.floor(random() * 3) + (bright ? 3 : 0)];
      pen.globalAlpha = .18 + random() * .82;
      pen.drawImage(sprite, x - size / 2, y - size / 2, size, size);
    }
    pen.globalAlpha = 1;
    pen.globalCompositeOperation = "source-over";
    const shade = pen.createRadialGradient(w/2, h/2, 0, w/2, h/2, Math.min(w, h) * .5);
    shade.addColorStop(0, "#03070eff");
    shade.addColorStop(1, "#03070e00");
    pen.fillStyle = shade;
    pen.fillRect(0, 0, w, h);
    view.drawImage(sky, 0, 0);
  }


  new ResizeObserver(render).observe(canvas);
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  const start = performance.now();
  let timer: number;
  function fracture() {
    clearTimeout(timer);
    view.drawImage(sky, 0, 0);
    if (!motion.matches) return;
    const time = performance.now();
    const phase = (time - start) % 7000;
    if (phase >= 6300 && phase < 6720) {
      const { width, height } = sky;
      for (let i = 0; i < 12; i++) {
        const y = Math.floor(height * (.48 + .34 * Math.sin(i * 7)));
        const shift = Math.round(width * .06 * Math.sin(i + Math.floor(phase / 70)));
        const band = Math.ceil(height * (i % 3 ? .004 : .026));
        view.drawImage(sky, 0, y, width, band, shift, y, width, band);
      }
      timer = window.setTimeout(fracture, 70);
    } else {
      const next = phase < 6300 ? 6300 : 13300;
      timer = window.setTimeout(fracture, next - phase);
    }
  }
  motion.onchange = fracture;
  fracture();
}
