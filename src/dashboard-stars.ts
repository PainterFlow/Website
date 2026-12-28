import { addGalaxy, sprite, starSprites, startStars, type Star, type StarScene } from "./stars";

type Period = { points: { views: number; bots: number }[] };
const tau = 2 * Math.PI;
const scatter = () => Math.random() + Math.random() - 1;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const [ice, white, amber, beacon, pearl, gold] = starSprites;

function highlight(star: Star, image: HTMLCanvasElement, radius: number) {
  star.image = image;
  star.radius = radius;
  star.brightness = .95;
}

function settings(): StarScene {
  let start = -Infinity;
  let centerX = 0, centerY = 0;
  let particles: Star[] = [];
  let spinning = false;
  return {
    skyDensity: .48,
    background(star, width, height) {
      // Two loose streams leave open sky behind the gear.
      const u = star.x / width - .5;
      if (Math.random() < .7) star.y = height * (.44 + .55 * u + .18 * scatter());
      star.brightness *= Math.min(1, Math.abs(u) * 4);
    },
    layout(stars, w, h, add) {
      centerX = w / 2;
      centerY = h * .39;
      const size = Math.min(w * .32, h * .29);
      const count = Math.max(1000, Math.round(size ** 2 / 6));
      for (let i = 0; i < count; i++) {
        const tooth = i % 8;
        const axis = tooth * tau / 8 - Math.PI / 8;
        // Sample a dense inner rim, a dusty body and eight tapered teeth.
        const outer = Math.random() < .37;
        const radius = outer ? .67 + Math.random() * .32
          : Math.random() < .28 ? .38 + .045 * scatter() : .39 + .32 * Math.random();
        const angle = outer ? axis + (Math.random() - .5) * (.45 - .32 * (radius - .67)) : Math.random() * tau;
        const r = size * (radius + .044 * scatter());
        const star = add(centerX + r * Math.cos(angle), centerY + r * Math.sin(angle));
        star.image = Math.random() < .44 ? ice : white;
        star.brightness *= .65 + Math.random() * .35;
        if (outer && i < 80) star.image = amber;
      }
      for (let i = 0; i < 8; i++) {
        const a = i * tau / 8 - Math.PI / 8;
        const r = size * (.83 + .1 * Math.sin(i * 5));
        highlight(add(centerX + r * Math.cos(a), centerY + r * Math.sin(a)),
          [beacon, pearl, gold, pearl][i % 4], size * (.18 + .16 * Math.random()));
      }
      particles = stars.slice();
    },
    doubleTap() {
      if (performance.now() - start > 1200) start = performance.now();
    },
    animate(now, positions) {
      const t = reduced.matches ? 1 : Math.min(1, (now - start) / 1200);
      if (t === 1 && !spinning) return;
      spinning = t < 1;
      const angle = tau * t * t * (3 - 2 * t);
      const cos = Math.cos(angle), sin = Math.sin(angle);
      particles.forEach((star, i) => {
        const x = star.x - centerX, y = star.y - centerY;
        const age = Math.max(0, (t - star.depth * .35) / (1 - star.depth * .35));
        const burst = i % 5 === 0 ? 1 + (1 + star.depth * 2) * Math.sin(age * Math.PI) ** 2 : 1;
        positions[2*i] = star.dx + burst * (x*cos - y*sin) - x;
        positions[2*i+1] = star.dy + burst * (x*sin + y*cos) - y;
      });
    },
  };
}

function users(): StarScene {
  return {
    skyDensity: .28,
    background(star, _, height) { star.y = Math.random() * height; },
    layout(stars, w, h, add) {
      const size = Math.min(w * .28, h * .45);
      const clusters = [
        { kind: "spiral", x: .48, y: .39, scale: 1, tilt: -.52, ratio: .62 },
        { kind: "two-arm", x: .13, y: .23, scale: .54, tilt: .4, ratio: .7 },
        { kind: "disk", x: .84, y: .54, scale: .7, tilt: -.31, ratio: .19 },
      ];
      for (const cluster of clusters) {
        const x = w * cluster.x, y = h * cluster.y;
        const first = stars.length;
        addGalaxy(stars, w, h, x, y, size * cluster.scale, cluster);
        for (let i = first; i < stars.length; i++) {
          const star = stars[i];
          star.brightness = Math.min(.95, star.brightness * 1.65);
          star.sensitivity *= 6;
          if (i % 137 === 0) highlight(star, i % 2 ? pearl : beacon, 9 + Math.random() * 12);
        }
        highlight(add(x,y), gold, 32 * cluster.scale);
      }
    },
  };
}

function stats(canvas: HTMLCanvasElement) {
  const periods: Period[] = JSON.parse(canvas.dataset.periods || "null") || [];
  const green = sprite("#86ffd0", "#29bf92", 0, .06, "#a4ffcf");
  const orange = sprite("#ffb569", "#e77428", 0, .06, "#ffcb81");
  let index = 0, start = -Infinity, height = 0;
  let lines: { star: Star; u: number; key: "views" | "bots"; from: number; to: number }[] = [];
  function series() {
    const points = periods[index]?.points || [];
    const peak = Math.max(1, ...points.flatMap(p => [p.views, p.bots]));
    return (u: number, key: "views" | "bots") => {
      if (!points.length) return 0;
      const at = Math.max(0, Math.min(1, u)) * (points.length - 1);
      const left = points[Math.floor(at)][key], right = points[Math.ceil(at)][key];
      return (left + (right - left) * (at % 1)) / peak;
    };
  }
  function progress(now: number) {
    const t = reduced.matches ? 1 : Math.max(0, Math.min(1, (now - start) / 780));
    return t * t * (3 - 2 * t);
  }
  const sky = startStars(canvas, {
    sprites: [green, orange],
    skyDensity: .32,
    background(star, _, h) { star.y = Math.random() ** 1.5 * h; },
    layout(_, w, h, add) {
      height = h;
      lines = [];
      const value = series();
      for (const key of ["views", "bots"] as const) {
        for (let x = -12; x < w + 12; x += .8) {
          const u = (x + scatter()) / w;
          const v = value(u, key);
          const star = add(w*u, h * (key === "views" ? .62 : .66) + scatter() * (Math.random() < .85 ? 5 : 20));
          star.image = key === "views" ? green : orange;
          star.radius *= .8 + Math.random() * .7;
          if (Math.random() < .012) highlight(star, key === "views" ? pearl : gold, 10 + Math.random() * 14);
          lines.push({ star, u, key, from: v, to: v });
        }
      }
    },
    animate(now, positions) {
      const t = progress(now);
      lines.forEach(({ star, from, to }, i) => {
        positions[2*i+1] = star.dy - height * .48 * (from + (to - from) * t);
      });
    },
  });
  const buttons = document.querySelectorAll<HTMLButtonElement>("#traffic-range-options button");
  buttons.forEach((button, i) => button.addEventListener("click", () => {
    const now = performance.now();
    const t = progress(now);
    index = i;
    const value = series();
    for (const line of lines) {
      line.from += (line.to - line.from) * t;
      line.to = value(line.u, line.key);
    }
    start = now;
    sky.refresh();
  }));
  canvas.onclick = () => buttons[(index + 1) % buttons.length]?.click();
}

function audit(canvas: HTMLCanvasElement) {
  let offset = 0, spacing = 0, halfWidth = 0;
  let rows: { star: Star; origin: number }[] = [];
  const sky = startStars(canvas, {
    skyDensity: .38,
    background(star, w, h) {
      star.y = Math.random() * h;
      if (Math.random() < .65) star.x = w * (.12 + (star.y/h)*.22 + scatter()*.12 + (Math.random() < .5 ? 0 : .54));
    },
    layout(_, w, h, add) {
      const size = Math.min(w * .27, h * .225);
      spacing = size * .5;
      halfWidth = size * 1.42;
      rows = [];
      for (let i = -2; i <= 2; i++) {
        const y = h * .41 + i * spacing;
        for (let j = 0; j < size * 3; j++) {
          const bottom = j % 3 === 0;
          const star = j < size * .65
            ? add(w/2 - size * 1.19 + scatter() * size * .19, y + scatter() * size * .19)
            : add(w/2 + size * (-.86 + Math.random() * (bottom ? 1.34 : 2.2)), y + size * ((bottom ? .08 : -.07) + scatter() * .055));
          if (j === 0) highlight(star, i % 2 ? gold : beacon, size * .23);
          rows.push({ star, origin: i * spacing });
        }
      }
    },
    animate(_, positions) {
      const loop = spacing * 5;
      rows.forEach(({ star, origin }, i) => {
        const y = origin - offset;
        positions[2*i+1] = star.dy - offset - Math.round(y / loop) * loop;
      });
    },
  });
  const overList = (x: number) => Math.abs(x - canvas.clientWidth/2) < halfWidth;
  function scroll(delta: number) {
    offset = (offset + delta) % (5 * spacing);
    sky.refresh();
  }
  canvas.addEventListener("wheel", e => {
    if (!overList(e.offsetX) || e.ctrlKey) return;
    e.preventDefault();
    scroll(e.deltaY);
  }, { passive: false });
  let y = 0;
  canvas.onpointerdown = e => {
    y = e.clientY;
    if (e.pointerType === "touch" && overList(e.offsetX)) {
      canvas.style.touchAction = "pinch-zoom";
      setTimeout(() => { canvas.style.touchAction = ""; }, 600);
    }
  };
  canvas.onpointermove = e => {
    if (!e.buttons || !overList(e.offsetX)) return;
    scroll(y - e.clientY);
    y = e.clientY;
  };
}

export function dashboardStars(canvas: HTMLCanvasElement) {
  switch (canvas.dataset.dashboard) {
    case "settings": return startStars(canvas, settings());
    case "users": return startStars(canvas, users());
    case "stats": return stats(canvas);
    case "audit": return audit(canvas);
  }
}
