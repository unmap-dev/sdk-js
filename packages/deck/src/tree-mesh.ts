/**
 * Instanced trees in crown radii (x, y) and tree heights (z). The bottom of the stem
 * is buried to accommodate the mismatch between terrain samples and the rendered mesh.
 * Vertex colours bake in the shade beneath each bough. Vary the tint per instance.
 */
import { hash32 } from "./trees";

export type TreeKind = "fir" | "hardwood";
export type Detail = 0 | 1 | 2;
type Vec = [number, number, number];
const TAU = Math.PI * 2;
const noise = (i: number, j: number) => hash32(i, j) / 4294967296;
const tint = (rgb: Vec, k: number): Vec => [rgb[0] * k, rgb[1] * k, rgb[2] * k];

class Mesh {
  positions: number[] = [];
  colors: number[] = [];

  face(a: Vec, b: Vec, c: Vec, ca: Vec, cb = ca, cc = ca) {
    this.positions.push(...a, ...b, ...c);
    this.colors.push(...ca, ...cb, ...cc);
  }

  // Triangular stems taper to a point. The next fork starts inside the previous one.
  stem(a: Vec, b: Vec, radius: number) {
    const bark: Vec = [0.42, 0.36, 0.31];
    const base = (angle: number): Vec => [a[0] + radius * Math.cos(angle), a[1] + radius * Math.sin(angle), a[2]];
    for (let i = 0; i < 3; i++) {
      this.face(base(i * TAU / 3), base((i + 1) * TAU / 3), b, tint(bark, 0.8 + 0.2 * i));
    }
  }
}

function fir(mesh: Mesh, detail: Detail, winter: boolean) {
  const needles: Vec = winter ? [0.17, 0.30, 0.255] : [0.21, 0.39, 0.25];
  const snow: Vec = [0.88, 0.94, 1];
  const axis = (z: number): Vec => [0.2 * z * z, -0.09 * z, z];
  mesh.stem(axis(0), axis(0.68), 0.095);

  // A small tuft closes the leader. At a distance two more tufts stand in for the lower limbs.
  function tuft(z: number, radius: number, top: number) {
    const [x, y] = axis(z);
    const point = (i: number): Vec => {
      const a = i * TAU / 6 + z * 9;
      const r = radius * (i % 2 ? 0.72 : 1);
      return [x + r * Math.cos(a), y + r * Math.sin(a), z + (i % 2) * 0.04];
    };
    for (let i = 0; i < 6; i++) {
      const tip = winter ? snow : tint(needles, 1.5);
      mesh.face(point(i), point((i + 1) % 6), axis(top), needles, needles, tip);
    }
  }
  if (!detail) {
    tuft(0.18, 1, 0.61);
    tuft(0.42, 0.79, 0.83);
    tuft(0.65, 0.5, 1);
    return;
  }
  tuft(0.78, 0.24, 1);

  // A spiral of overlapping boughs. Each carries a raised ridge of snow above a
  // skirt of needles. Wider, lower branches droop farther under the same load.
  const branches = detail === 2 ? 52 : 22;
  for (let i = 0; i < branches; i++) {
    const t = i / branches;
    const angle = i * 2.4 + 0.42 * noise(i, 1);
    const h = 0.33 + t * 0.59;
    const r = (0.78 + 0.32 * noise(i, 2)) * (1 - 0.82 * t ** 1.55);
    const width = r * (detail === 2 ? 0.46 : 0.68);
    const sag = (0.1 + 0.09 * noise(i, 3)) * (1 - 0.62 * t);
    const [x, y] = axis(h);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const point = (reach: number, side: number, z: number): Vec =>
      [x + dx * reach * r - dy * side * width, y + dy * reach * r + dx * side * width, z];
    const root = point(-0.12, 0, h + 0.04);
    const left = point(0.53, -1, h - sag * 0.84);
    const right = point(0.57, 1, h - sag * 0.78);
    const ridge = point(0.63, 0, h - sag * 0.06);
    const end = point(1, noise(i, 4) - 0.5, h - sag);
    const green = tint(needles, 0.72 + 0.52 * noise(i, 5));
    const frost = winter && noise(i, 6) < 0.74;
    const top = frost ? tint(snow, 0.86 + 0.14 * noise(i, 7)) : tint(green, 1.65);
    const edge = frost ? tint(snow, 0.76 + 0.24 * noise(i, 8)) : green;
    const dark = tint(green, 0.54);
    mesh.face(root, left, ridge, green, edge, top);
    mesh.face(root, ridge, right, dark, top, green);
    mesh.face(left, end, ridge, green, edge, top);
    mesh.face(ridge, end, right, top, edge, dark);
  }
}

function hardwood(mesh: Mesh, detail: Detail) {
  mesh.stem([0, 0, 0], [0.14, 0, 1], 0.13);
  const limbs = [6, 8, 11][detail]!;
  for (let i = 0; i < limbs; i++) {
    const a = i * 2.4;
    const h = 0.38 + (i / limbs) * 0.38;
    const reach = (1.27 - h) * (0.84 + noise(i, 3) * 0.42);
    const end = Math.min(0.985, h + 0.19 + 0.21 * noise(i, 4));
    const point = (t: number): Vec => [0.14 * h + t * reach * Math.cos(a), t * reach * Math.sin(a), h + t * (end - h)];
    mesh.stem(point(0), point(1), detail === 0 ? 0.105 : 0.075);
    if (!detail) continue;
    const forks = detail === 1 ? 2 : 5;
    for (let k = 0; k < forks; k++) {
      const [x, y, z] = point(0.34 + (k / forks) * 0.64);
      const angle = a + (k % 2 ? 1 : -1) * (0.5 + noise(i, k));
      const r = 0.19 + 0.27 * noise(i + 4, k);
      mesh.stem([x, y, z], [x + r * Math.cos(angle), y + r * Math.sin(angle), Math.min(1, z + 0.07 + 0.18 * noise(i, k + 7))], 0.05);
    }
  }
}

export function treeMesh(kind: TreeKind, detail: Detail, winter: boolean) {
  const mesh = new Mesh();
  if (kind === "fir") fir(mesh, detail, winter);
  else hardwood(mesh, detail);
  return {
    attributes: {
      POSITION: { value: Float32Array.from(mesh.positions), size: 3 },
      COLOR_0: { value: Float32Array.from(mesh.colors), size: 3 },
    },
  };
}
