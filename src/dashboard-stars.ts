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
  const spins: { start: number; windUp: boolean }[] = [];
  let centerX = 0, centerY = 0;
  let particles: Star[] = [];
  let spinning = false;
  let sparks: { delay: number; born: number; life: number; x: number; y: number; vx: number; vy: number; gravity: number }[] = [];
  function rotation(t: number, windUp = true) {
    // A short wind-up followed by a fast turn and a soft stop.
    if (windUp && t < .12) return -.12 * Math.sin(t / .12 * Math.PI / 2) ** 2;
    const u = Math.min(1, windUp ? (t - .12) / .88 : t);
    const back = windUp ? .12 : 0;
    return -back + (tau + back) * (1 - (1 - u) ** 4 * (1 + 4 * u));
  }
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
      sparks = Array.from({ length: 420 }, (_, i) => {
        const delay = 145 + Math.random() ** 1.6 * 525;
        const axis = rotation(delay / 1080) + (i % 8) * tau / 8 - Math.PI / 8;
        const angle = axis + .52 + scatter() * .85;
        const speed = size * (1.7 + Math.random() ** 2 * 8);
        const spark = add(centerX, centerY);
        spark.image = i % 4 === 0 ? amber : i % 3 ? ice : white;
        if (i % 23 === 0) highlight(spark, i % 2 ? gold : beacon, 11 + 12 * Math.random());
        return {
          delay, born: -Infinity, life: 360 + Math.random() * 550,
          x: size * .91 * Math.cos(axis), y: size * .91 * Math.sin(axis),
          vx: speed * Math.cos(angle), vy: speed * Math.sin(angle), gravity: size * (.3 + Math.random()),
        };
      });
      spinning = true;
    },
    doubleTap() {
      if (reduced.matches) return;
      const start = performance.now();
      const last = spins.at(-1);
      spins.push({ start, windUp: !last || start - last.start >= 1080 });
    },
    animate(now, positions) {
      while (spins.length && (reduced.matches || now - spins[0].start >= 1600)) spins.shift();
      if (!spinning && !spins.length) return;
      spinning = spins.length > 0;
      const angle = spins.reduce((sum, spin) => sum + rotation(Math.max(0, now - spin.start) / 1080, spin.windUp), 0);
      const cos = Math.cos(angle), sin = Math.sin(angle);
      particles.forEach((star, i) => {
        const x = star.x - centerX, y = star.y - centerY;
        positions[4*i] = star.dx + x*cos - y*sin - x;
        positions[4*i+1] = star.dy + x*sin + y*cos - y;
      });
      sparks.forEach((spark, i) => {
        const base = (particles.length + i) * 4;
        // Keep sparks in flight when another turn starts.
        for (const spin of spins) {
          const born = spin.start + spark.delay;
          if (born > now) break;
          if (born >= spark.born + spark.life) spark.born = born;
        }
        const age = spinning ? now - spark.born : Infinity;
        if (age <= 0 || age >= spark.life) {
          positions[base + 3] = 0;
          return;
        }
        const t = age / 1000;
        const distance = (1 - Math.exp(-3.1 * t)) / 3.1;
        positions[base] = spark.x + spark.vx * distance;
        positions[base + 1] = spark.y + spark.vy * distance + spark.gravity * t*t;
        positions[base + 3] = Math.min(1, age / 28) * (1 - (age / spark.life) ** 2);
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
  // Public headers use illustrative curves without dashboard traffic data.
  if (!canvas.dataset.periods) {
    periods.push({ points: [3, 5, 4, 8, 6, 9, 5, 7, 4].map((views, i) => ({ views, bots: 1 + i % 3 })) });
  }
  const green = sprite("#86ffd0", "#29bf92", 0, .06, "#a4ffcf");
  const orange = sprite("#ffb569", "#e77428", 0, .06, "#ffcb81");
  let index = 0, start = -Infinity, height = 0;
  let lines: { star: Star; u: number; key: "views" | "bots"; from: number; to: number; delay: number }[] = [];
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
  function progress(now: number, delay: number) {
    const t = reduced.matches ? 1 : Math.max(0, Math.min(1, (now - start - delay) / 650));
    return t*t*t * (10 + t * (6*t - 15));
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
          const delay = 230 * u + (key === "bots" ? 65 : 0) + star.depth * 45;
          lines.push({ star, u, key, from: v, to: v, delay });
        }
      }
    },
    animate(now, positions) {
      lines.forEach(({ star, from, to, delay }, i) => {
        const t = progress(now, delay);
        const lift = 4 * t * (1 - t);
        positions[4*i] = star.dx + lift * Math.cos(star.phase) * 6;
        positions[4*i+1] = star.dy - height * .48 * (from + (to - from) * t) + lift * Math.sin(star.phase) * 9;
      });
    },
  });
  const buttons = document.querySelectorAll<HTMLButtonElement>("#traffic-range-options button");
  buttons.forEach((button, i) => button.addEventListener("click", () => {
    const now = performance.now();
    if (i === index) return;
    index = i;
    const value = series();
    for (const line of lines) {
      line.from += (line.to - line.from) * progress(now, line.delay);
      line.to = value(line.u, line.key);
    }
    start = now;
    sky.refresh(1000);
  }));
  canvas.onclick = () => buttons[(index + 1) % buttons.length]?.click();
}

function audit(canvas: HTMLCanvasElement) {
  let from = 0, target = 0, start = -Infinity;
  function position(now: number) {
    const t = reduced.matches ? 1 : Math.max(0, Math.min(1, (now - start) / 480));
    return from + (target - from) * (1 - (1 - t) ** 3 * (1 + 3*t));
  }
  let spacing = 0;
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
      rows = [];
      for (let i = -2; i <= 2; i++) {
        const y = h * .41 + i * spacing;
        const length = [.9, .7, 1, .83, .78][i+2];
        for (let j = 0; j < size * 3; j++) {
          const bottom = j % 3 === 0;
          const star = j < size * .65
            ? add(w/2 - size * 1.19 + scatter() * size * .19, y + scatter() * size * .19)
            : add(w/2 + size * (-.86 + Math.random() * (bottom ? 1.34 : 2.2 * length)), y + size * ((bottom ? .08 : -.07) + scatter() * .055));
          if (j === 0) highlight(star, i % 2 ? gold : beacon, size * .23);
          rows.push({ star, origin: i * spacing });
        }
      }
    },
    animate(now, positions) {
      const offset = position(now) * spacing;
      const loop = spacing * 5;
      rows.forEach(({ star, origin }, i) => {
        const y = origin + offset;
        const wrapped = y - Math.round(y / loop) * loop;
        positions[4*i+1] = star.dy + wrapped - origin;
        positions[4*i+3] = Math.max(0, Math.min(1, (2.5 - Math.abs(wrapped / spacing)) * 1.5));
      });
    },
  });
  function step(direction: number) {
    const now = performance.now();
    from = position(now);
    target += direction;
    start = now;
    sky.refresh(500);
  }
  canvas.onclick = event => step(event.offsetY < canvas.clientHeight * .41 ? -1 : 1);
  canvas.onkeydown = event => {
    if (!["ArrowUp", "ArrowDown", "Enter", " "].includes(event.key)) return;
    event.preventDefault();
    step(event.key === "ArrowUp" ? -1 : 1);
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
