import type { Star } from "./stars";

const vertex = `#version 300 es
layout(location=0) in vec4 shape; // x, y, radius, texture layer
layout(location=1) in vec4 motion; // burst velocity, phase, depth
layout(location=2) in vec2 light; // brightness, reveal delay
layout(location=3) in vec4 displacement;
uniform vec2 viewport;
uniform float time, reveal, progress, pixelRatio;
flat out float layer;
out float opacity;

void main() {
  float depth = motion.w;
  float wave = time * (0.22 + depth * 0.28) + motion.z;
  float travel = max(0., progress - depth * 0.13);
  vec2 center = shape.xy + displacement.xy
    + (2. + depth * 5.) * vec2(cos(wave), sin(wave))
    + travel * travel * 1.7 * motion.xy;
  gl_Position = vec4((center / viewport * 2. - 1.) * vec2(1., -1.), 0., 1.);
  gl_PointSize = shape.z * 2. * pixelRatio;
  layer = shape.w;
  opacity = light.x * clamp((reveal - light.y) * 4., 0., 1.)
    * (0.91 + 0.09 * sin(time * 1.7 + motion.z))
    * min(1., (1. - progress) * 4.) * displacement.w;
}`;

const fragment = `#version 300 es
precision highp float;
uniform highp sampler2DArray sprites;
flat in float layer;
in float opacity;
out vec4 color;
void main() {
  color = texture(sprites, vec3(gl_PointCoord, layer), -1.0) * opacity;
}`;

function webGL(gl: WebGL2RenderingContext, images: HTMLCanvasElement[], displacementComponents: number) {
  const program = gl.createProgram()!;
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || "Star shader failed to link");
  }
  gl.useProgram(program);
  const viewport = gl.getUniformLocation(program, "viewport");
  const pixelRatio = gl.getUniformLocation(program, "pixelRatio");
  const time = gl.getUniformLocation(program, "time");
  const reveal = gl.getUniformLocation(program, "reveal");
  const progress = gl.getUniformLocation(program, "progress");

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  const target = gl.TEXTURE_2D_ARRAY;
  gl.bindTexture(target, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const size = images[0].width;
  gl.texStorage3D(target, 1 + Math.log2(size), gl.RGBA8, size, size, images.length);
  images.forEach((image, i) => {
    gl.texSubImage3D(target, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, image);
  });
  gl.generateMipmap(target);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  function attribute(index: number, components: number, stride: number, offset: number) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, components, gl.FLOAT, false, stride * 4, offset * 4);
  }
  const fixed = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, fixed);
  attribute(0, 4, 10, 0);
  attribute(1, 4, 10, 4);
  attribute(2, 2, 10, 8);
  const offsets = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, offsets);
  attribute(3, displacementComponents, displacementComponents, 0);

  return {
    resize(stars: Star[], width: number, height: number) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform2f(viewport, width, height);
      gl.uniform1f(pixelRatio, gl.drawingBufferWidth / width);
      const data = new Float32Array(stars.length * 10);
      stars.forEach((s, i) => data.set([
        s.x, s.y, s.radius, images.indexOf(s.image), s.vx, s.vy, s.phase, s.depth,
        s.brightness, s.delay,
      ], i * 10));
      gl.bindBuffer(gl.ARRAY_BUFFER, fixed);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, offsets);
      gl.bufferData(gl.ARRAY_BUFFER, stars.length * displacementComponents * 4, gl.DYNAMIC_DRAW);
    },
    draw(seconds: number, light: number, burst: number, positions: Float32Array, changed: boolean) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (burst >= 1) return;
      if (changed) gl.bufferSubData(gl.ARRAY_BUFFER, 0, positions);
      gl.uniform1f(time, seconds);
      gl.uniform1f(reveal, light);
      gl.uniform1f(progress, burst);
      // One vertex per sprite avoids thousands of tiny quad instances on software GPUs.
      gl.drawArrays(gl.POINTS, 0, positions.length / displacementComponents);
    },
  };
}

function canvas2D(canvas: HTMLCanvasElement, displacementComponents: number) {
  const ctx = canvas.getContext("2d")!;
  const offsets = !!canvas.dataset.missing || !!canvas.dataset.dashboard;
  let stars: Star[];
  return {
    resize(next: Star[], width: number, height: number) {
      stars = next;
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.globalCompositeOperation = "lighter";
    },
    draw(time: number, reveal: number, progress: number, positions?: Float32Array) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (progress >= 1) return;
      for (const [index, s] of stars.entries()) {
        const entrance = Math.min(1, (reveal - s.delay) * 4);
        if (entrance <= 0) continue;
        const offset = index * displacementComponents;
        const dynamic = displacementComponents === 4 && positions;
        const dx = (dynamic || offsets) && positions ? positions[offset] : s.dx;
        const dy = (dynamic || offsets) && positions ? positions[offset + 1] : s.dy;
        const alpha = dynamic ? positions[offset + 3] : 1;
        const wave = time * s.frequency + s.phase;
        const travel = Math.max(0, progress - s.depth * 0.13) ** 2 * 1.7;
        const x = s.x + dx + s.drift * Math.cos(wave) + travel * s.vx;
        const y = s.y + dy + s.drift * Math.sin(wave) + travel * s.vy;
        const r = s.radius;
        ctx.globalAlpha = s.brightness * entrance * (0.91 + 0.09 * Math.sin(time * 1.7 + s.phase))
          * Math.min(1, (1 - progress) * 4) * alpha;
        ctx.drawImage(s.image, x - r, y - r, r * 2, r * 2);
      }
    },
  };
}

export function createRenderer(canvas: HTMLCanvasElement, images: HTMLCanvasElement[], displacementComponents = 2) {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
  if (!gl) return canvas2D(canvas, displacementComponents);
  return webGL(gl, images, displacementComponents);
}
