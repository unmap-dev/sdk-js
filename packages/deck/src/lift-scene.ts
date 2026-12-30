import { SimpleMeshLayer } from "@deck.gl/mesh-layers";
import { PathLayer } from "@deck.gl/layers";
import { bearing, scaled } from "./geometry";
import { liftLoop } from "./lift-loop";
import { liftMeshes, ROPE_RADIUS } from "./lift-mesh";
import { LIFT_COLORS, type LiftsInput } from "./layers";
import type { Lift3d, Lifts3dDocument, LngLatZ, RGBA } from "./types";

export interface LiftSceneOptions {
  id?: string;
  /** Insert the hardware below this MapLibre layer, for example the ski labels. */
  beforeId?: string;
  exaggeration?: number;
  /** Scale for moving vehicles only. Clamped to keep the two sides of the line separate. */
  vehicleScale?: number;
  /** Whether each lift is running. Defaults to illustrative motion for all supported lifts. */
  running?: (lift: Lift3d) => boolean;
  /** Cable ink. Its alpha also controls the tower, terminal and vehicle opacity. */
  color?: (lift: Lift3d) => RGBA;
  selected?: (lift: Lift3d) => boolean;
  /** Render terrain samples are used for the *foot* of the tower, never the suspension point. */
  ground?: (lng: number, lat: number) => number | null;
  pickable?: boolean;
}

type Model = keyof typeof liftMeshes;
interface Instance {
  of: Lift3d;
  position: LngLatZ;
  yaw: number;
  scale: LngLatZ;
  tint: RGBA;
}
interface Vehicle extends Instance {
  sample: (seconds: number) => ReturnType<ReturnType<typeof liftLoop>["at"]>;
}
type Line = { of: Lift3d; path: LngLatZ[]; ink: RGBA; width: number };

/** A continuous circulating lift. Surface lifts and reversible trams keep their single line. */
function circulating(lift: Lift3d) {
  return ["chair_lift", "gondola", "mixed_lift"].includes(lift.aerialway);
}

/**
 * Prepare once per data or style change. Supply elapsed seconds to frame() from the caller's
 * clock. Static layers and meshes are shared between frames. Vehicle speeds are illustrative.
 */
export function createLiftScene(input: LiftsInput, options: LiftSceneOptions = {}) {
  const lifts: readonly Lift3d[] = Array.isArray(input) ? input : (input as Lifts3dDocument).lifts;
  const id = options.id ?? "unmap-lifts";
  const ex = options.exaggeration ?? 1;
  const scale = Math.max(0.6, Math.min(1.45, options.vehicleScale ?? 1));
  const lines: Line[] = [];
  const stations = new Set<string>();
  const fixed: Record<Model, Instance[]> = { tower: [], terminal: [], chair: [], cabin: [] };
  const moving: Record<"chair" | "cabin", Vehicle[]> = { chair: [], cabin: [] };
  for (const lift of lifts) {
    const cable = lift.cable;
    if (cable.length < 2) continue;
    const ink = options.color?.(lift) ?? LIFT_COLORS.default;
    const width = options.selected?.(lift) ? 2.15 : 1.2;
    if (!circulating(lift)) {
      lines.push({ of: lift, path: cable.map((p) => scaled(p, ex)), ink, width });
      continue;
    }
    const loop = liftLoop(lift, ROPE_RADIUS, ex);
    // Short, unnamed spurs such as the one at K-1 can lead to storage. Keep their
    // geometry without inventing a second boarding area and passenger service.
    if (!lift.name && !lift.pylons.length && loop.length < 120) {
      lines.push({ of: lift, path: cable.map((p) => scaled(p, ex)), ink, width });
      continue;
    }
    lines.push({ of: lift, path: loop.line, ink, width });
    const tint: RGBA = [255, 255, 255, ink[3]];
    const base = { of: lift, tint };
    for (const i of [0, cable.length - 1]) {
      const position = scaled(cable[i]!, ex);
      const yaw = -bearing(cable[Math.max(0, i - 1)]!, cable[Math.min(cable.length - 1, i + 1)]!);
      const station = lift.stations[i === 0 ? 0 : 1];
      // Adjacent stages may share one intermediate station.
      const key = station.join(",");
      if (stations.has(key)) continue;
      stations.add(key);
      const height = position[2] - station[2] * ex;
      fixed.terminal.push({ ...base, position, yaw, scale: [1, 1, Math.max(1, height / 7)] });
    }
    for (const p of lift.pylons) {
      // The pylon z in older releases can differ from the cable at that point.
      let i = 0,
        best = Infinity;
      for (let j = 0; j < cable.length; j++) {
        const q = cable[j]!;
        const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
        if (d < best) {
          best = d;
          i = j;
        }
      }
      const position = scaled([p[0], p[1], cable[i]![2]], ex);
      const yaw = -bearing(cable[Math.max(0, i - 1)]!, cable[Math.min(cable.length - 1, i + 1)]!);
      const ground = options.ground?.(p[0], p[1]);
      const height = ground == null ? 12 * ex : Math.min(55, Math.max(6, position[2] - ground + 2));
      fixed.tower.push({ ...base, position, yaw, scale: [1, 1, height / 12] });
    }
    const gondola = lift.aerialway === "gondola";
    const speed = gondola ? 5.5 : 4.5;
    const count = Math.min(320, Math.max(2, Math.round(loop.length / (gondola ? 61 : 36))));
    const running = options.running?.(lift) ?? true;
    for (let i = 0; i < count; i++) {
      const kind = gondola || (lift.aerialway === "mixed_lift" && i % 4 === 0) ? "cabin" : "chair";
      const phase = ((i + 0.5) * loop.length) / count;
      const sample = (seconds: number) => loop.at(phase + seconds * speed);
      const item: Instance = { ...base, ...sample(0), scale: [scale, scale, Math.min(scale, 1.16)] };
      if (running) moving[kind].push({ ...item, sample });
      else fixed[kind].push(item);
    }
  }

  const pickable = options.pickable ?? false;
  const placement = options.beforeId ? { beforeId: options.beforeId } : {};
  const rope = (casing: boolean) =>
    new PathLayer<Line>({
      ...placement,
      id: id + (casing ? "-outline" : "-rope"),
      data: lines,
      pickable,
      getPath: (l) => l.path,
      getWidth: (l) => l.width + (casing ? 1.2 : 0),
      getColor: (l) => (casing ? [255, 255, 255, Math.round(l.ink[3] * 0.74)] : l.ink),
      widthUnits: "pixels",
      billboard: true,
      jointRounded: true,
      parameters: { depthWriteEnabled: false },
    });
  const models = (kind: Model, data: Instance[], motion = false) =>
    new SimpleMeshLayer<Instance>({
      ...placement,
      id: id + (motion ? "-moving-" : "-") + kind,
      mesh: liftMeshes[kind],
      data,
      pickable,
      material: false,
      getPosition: (d) => d.position,
      getScale: (d) => d.scale,
      getOrientation: (d) => [0, d.yaw, 0],
      getColor: (d) => d.tint,
    });
  const layers = [
    rope(true),
    rope(false),
    ...(["tower", "terminal", "chair", "cabin"] as const)
      .filter((kind) => fixed[kind].length)
      .map((kind) => models(kind, fixed[kind])),
  ];
  const kinds = (["chair", "cabin"] as const).filter((kind) => moving[kind].length);
  return {
    moving: kinds.length > 0,
    frame(seconds: number) {
      return [
        ...layers,
        ...kinds.map((kind) =>
          models(
            kind,
            moving[kind].map((v) => ({ ...v, ...v.sample(seconds) })),
            true,
          ),
        ),
      ];
    },
  };
}
