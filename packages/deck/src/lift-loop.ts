import { bearing, scaled } from "./geometry";
import type { Lift3d, LngLatZ } from "./types";

const RAD = Math.PI / 180;
const METRES = 111320;

/** Model coordinates are east, north, up. Local +Y looks along the cable. */
export function offset(p: LngLatZ, heading: number, across: number, along = 0): LngLatZ {
  const cos = Math.cos(heading * RAD),
    sin = Math.sin(heading * RAD);
  return [
    p[0] + (cos * across + sin * along) / (METRES * Math.cos(p[1] * RAD)),
    p[1] + (cos * along - sin * across) / METRES,
    p[2],
  ];
}

function distance(a: LngLatZ, b: LngLatZ) {
  return Math.hypot((b[0] - a[0]) * METRES * Math.cos(a[1] * RAD), (b[1] - a[1]) * METRES, b[2] - a[2]);
}

/** Two parallel ropes joined by semicircles under the terminal covers. */
export function liftLoop(lift: Lift3d, radius: number, exaggeration: number) {
  const path: LngLatZ[] = [];
  const cable = lift.cable;
  for (const reverse of [false, true]) {
    const points = reverse ? [...cable].reverse() : cable;
    for (let i = 0; i < points.length; i++) {
      const p = points[i]!;
      const heading = bearing(points[Math.max(0, i - 1)]!, points[Math.min(points.length - 1, i + 1)]!);
      path.push(offset(p, heading, radius));
      if (i === points.length - 1) {
        for (let k = 1; k < 12; k++) {
          const angle = (Math.PI * k) / 12;
          path.push(offset(p, heading, radius * Math.cos(angle), radius * Math.sin(angle)));
        }
      }
    }
  }
  path.push(path[0]!);
  // Measure travel on the unexaggerated path. Changing relief cannot change lift speed.
  const distances = [0];
  for (let i = 1; i < path.length; i++) distances.push(distances[i - 1]! + distance(path[i - 1]!, path[i]!));
  const length = distances[distances.length - 1]!;
  const line = path.map((p) => scaled(p, exaggeration));

  function at(metres: number) {
    const d = ((metres % length) + length) % length;
    let lo = 0,
      hi = line.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (distances[mid]! <= d) lo = mid;
      else hi = mid;
    }
    const a = line[lo]!,
      b = line[hi]!;
    const f = (d - distances[lo]!) / (distances[hi]! - distances[lo]!);
    const position: LngLatZ = [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])];
    return { position, yaw: -bearing(a, b) };
  }
  return { line, length, at };
}
