import { sprite, startStars } from "./stars";

export function resultStars(canvas: HTMLCanvasElement, verified: boolean) {
  const color = verified ? "#53ff9e" : "#ff514b";
  const halo = verified ? "#15c875" : "#ff2119";
  const dust = sprite(color, halo, 0, .13, color);
  const flare = sprite(color, halo, 6);
  // Sample each stroke in proportion to its length so the check has even density.
  const strokes = verified
    ? [[-.56, -.02, -.18, .37], [-.18, .37, .57, -.42]]
    : [[-.43, -.43, .43, .43], [.43, -.43, -.43, .43]];
  const lengths = strokes.map(([x, y, u, v]) => Math.hypot(u - x, v - y));
  const split = lengths[0] / (lengths[0] + lengths[1]);

  startStars(canvas, {
    sprites: [dust, flare],
    layout(_, width, height, add) {
      const size = Math.min(width * .48, height * .32, 310);
      const count = Math.max(750, Math.round(size ** 2 / 21));
      const scatter = () => Math.random() + Math.random() + Math.random() - 1.5;
      for (let i = 0; i < count; i++) {
        const [x, y, u, v] = strokes[Math.random() < split ? 0 : 1];
        const t = Math.random();
        const spread = i % 7 ? .054 : .14;
        const star = add(
          width / 2 + size * (x + (u - x) * t + spread * scatter()),
          height / 2 + size * (y + (v - y) * t + spread * scatter()),
        );
        const bright = i % 151 === 0;
        star.image = bright ? flare : dust;
        star.radius = bright ? size * .09 : 2 + Math.random() ** 2 * 4;
        star.delay = .25 * t;
      }
    },
  });
}
