/** Original low-poly lift hardware in metres. Z=0 is the haul rope, +Y is forward. */
type XYZ = [number, number, number];
const steel: XYZ = [0.23, 0.31, 0.38];
const silver: XYZ = [0.71, 0.8, 0.85];
const rubber: XYZ = [0.065, 0.11, 0.17];
const glass: XYZ = [0.12, 0.32, 0.43];
const highlight: XYZ = [0.44, 0.75, 0.82];
const snow: XYZ = [0.95, 0.98, 1];
const red: XYZ = [0.91, 0.26, 0.12];
const blue: XYZ = [0.04, 0.43, 0.62];

/** Bake diffuse shading into the few shared meshes, independent of the host map's lights. */
class Model {
  positions: number[] = [];
  colors: number[] = [];

  face(a: XYZ, b: XYZ, c: XYZ, color: XYZ, shade: number) {
    this.positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(color[0] * shade, color[1] * shade, color[2] * shade);
  }

  /** Join two equal rings. Useful for tapered legs, round wheels and chamfered cabins. */
  solid(bottom: XYZ[], top: XYZ[], color: XYZ) {
    for (let i = 0; i < bottom.length; i++) {
      const j = (i + 1) % bottom.length;
      const light = 0.76 + 0.19 * Math.cos((2 * Math.PI * i) / bottom.length + 0.8);
      this.face(bottom[i]!, bottom[j]!, top[j]!, color, light);
      this.face(bottom[i]!, top[j]!, top[i]!, color, light);
      if (i > 0 && j !== 0) {
        this.face(top[0]!, top[i]!, top[j]!, color, 1);
        this.face(bottom[0]!, bottom[j]!, bottom[i]!, color, 0.55);
      }
    }
  }

  box(x: number, y: number, z: number, width: number, depth: number, height: number, color: XYZ, bevel = 0) {
    const w = width / 2,
      d = depth / 2,
      b = bevel;
    const ring = (h: number): XYZ[] => {
      const corners = b
        ? [
            [-w + b, -d],
            [w - b, -d],
            [w, -d + b],
            [w, d - b],
            [w - b, d],
            [-w + b, d],
            [-w, d - b],
            [-w, -d + b],
          ]
        : [
            [-w, -d],
            [w, -d],
            [w, d],
            [-w, d],
          ];
      return corners.map(([u, v]) => [x + u!, y + v!, h]);
    };
    this.solid(ring(z - height / 2), ring(z + height / 2), color);
  }

  /** Tapered circular strut with the axis running from a to b. */
  rod(a: XYZ, b: XYZ, r: number, color: XYZ, end = r, sides = 6) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz),
      xy = Math.hypot(dx, dy);
    const u = xy ? -dy / xy : 1,
      v = xy ? dx / xy : 0;
    const ring = (p: XYZ, radius: number): XYZ[] =>
      Array.from({ length: sides }, (_, i) => {
        const angle = (2 * Math.PI * i) / sides;
        const c = radius * Math.cos(angle),
          s = (radius * Math.sin(angle)) / len;
        return [p[0] + u * c - dz * v * s, p[1] + v * c + dz * u * s, p[2] + (dx * v - dy * u) * s];
      });
    this.solid(ring(a, r), ring(b, end), color);
  }

  mesh() {
    return {
      attributes: {
        POSITION: { size: 3, value: Float32Array.from(this.positions) },
        COLOR_0: { size: 3, value: Float32Array.from(this.colors) },
      },
    };
  }
}

function carrier(cabin: boolean) {
  const m = new Model();
  m.box(0, 0, 0, 0.28, 0.72, 0.22, rubber);
  // The hanger hooks around the outboard side of the sheaves.
  m.rod([0, 0, 0], [0.47, 0, -0.28], 0.095, steel);
  m.rod([0.47, 0, -0.28], [0.47, 0, -0.89], 0.095, steel);
  m.rod([0.47, 0, -0.89], [0, 0, -1.34], 0.095, steel);
  if (cabin) {
    m.box(0, 0, -1.49, 2.95, 2.53, 0.36, blue, 0.42);
    m.box(0, 0, -1.32, 2.79, 2.4, 0.13, snow, 0.4);
    m.box(0, 0, -2.37, 2.89, 2.5, 1.49, glass, 0.42);
    m.box(0, 0, -1.89, 2.91, 2.51, 0.13, highlight, 0.42);
    m.box(0, 0, -3.37, 2.94, 2.54, 0.66, blue, 0.42);
    m.box(0, 0, -3.74, 2.55, 2.25, 0.16, rubber, 0.29);
    for (const x of [-1, 0, 1]) m.box(x, 0, -2.35, 0.085, 2.54, 1.48, rubber);
    for (const y of [-0.79, 0, 0.79]) m.box(0, y, -2.35, 2.92, 0.09, 1.48, rubber);
  } else {
    m.box(0, 0, -1.36, 3.86, 0.14, 0.15, steel);
    for (const x of [-1.83, 1.83]) {
      m.rod([x, 0, -1.34], [x, -0.47, -3.19], 0.08, steel);
      m.rod([x, -0.47, -2.11], [x, 0.56, -2.73], 0.06, silver);
    }
    m.box(0, -0.43, -2.84, 3.74, 0.25, 0.96, rubber);
    m.box(0, -0.43, -2.4, 3.76, 0.28, 0.18, red);
    m.box(0, 0, -3.25, 3.8, 1.09, 0.21, steel);
    for (const x of [-1.38, -0.46, 0.46, 1.38]) m.box(x, 0.03, -3.11, 0.87, 0.9, 0.15, red);
    m.box(0, 0.56, -2.73, 3.74, 0.13, 0.14, rubber);
    for (const x of [-0.93, 0.93]) {
      m.rod([x, 0.56, -2.73], [x, 0.92, -3.88], 0.05, steel);
      m.box(x, 0.92, -3.88, 1.35, 0.17, 0.12, steel);
    }
  }
  return m.mesh();
}

export const ROPE_RADIUS = 3.15;

function tower() {
  const m = new Model();
  m.rod([0, 0, -12], [0, 0, -0.48], 0.63, steel, 0.37, 10);
  m.box(0, 0, -0.62, 6.1, 0.88, 0.57, steel);
  m.box(0, 0, -0.32, 5.85, 0.86, 0.09, snow);
  for (const sign of [-1, 1]) {
    const x = sign * ROPE_RADIUS;
    m.rod([0, 0, -3.35], [x * 0.78, 0, -0.75], 0.15, silver);
    m.box(x, 0, -0.55, 0.42, 3.35, 0.25, steel);
    for (const y of [-1.32, -0.44, 0.44, 1.32]) {
      m.rod([x - 0.18, y, -0.25], [x + 0.18, y, -0.25], 0.25, rubber, 0.25, 8);
    }
  }
  return m.mesh();
}

function terminal() {
  const m = new Model();
  for (const y of [-3.2, 3.2]) {
    m.box(0, y, -3.8, 1.45, 1.55, 8, steel);
    m.box(0, y, -0.23, 5, 1.6, 0.65, silver);
  }
  m.rod([0, 0, -0.31], [0, 0, 0.14], ROPE_RADIUS, rubber, ROPE_RADIUS, 18);
  m.box(0, 0, 0.53, 10.45, 16.5, 1.28, steel, 2.7);
  m.box(0, 0, 1.36, 10.6, 16.6, 1.21, blue, 2.8);
  m.box(0, 0, 2.02, 10.73, 16.72, 0.31, snow, 2.82);
  m.box(0, 0, 2.28, 4.8, 9, 0.37, silver, 0.7);
  m.box(0, 0, 2.48, 4.94, 9.14, 0.16, snow, 0.75);
  for (const x of [-5.28, 5.28]) {
    for (let j = -2; j <= 2; j++) m.box(x, j * 2, 1.4, 0.1, 1.73, 0.65, glass);
  }
  return m.mesh();
}

export const liftMeshes = { chair: carrier(false), cabin: carrier(true), tower: tower(), terminal: terminal() };
