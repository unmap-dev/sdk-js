import { describe, expect, it } from "vitest";
import { doc } from "./fixtures";
import { liftLoop } from "./lift-loop";
import { createLiftScene } from "./lift-scene";
import type { Lift3d, LngLatZ } from "./types";

const chair = doc.lifts[0]!;
type Frame = ReturnType<ReturnType<typeof createLiftScene>["frame"]>;
function instances(layers: Frame, id: string) {
  const layer = layers.find((l) => l.id === "unmap-lifts-" + id);
  return layer?.props.data as { position: LngLatZ; of: Lift3d; yaw: number; scale: LngLatZ }[];
}

describe("lift circulation", () => {
  it("travels up and down opposite ropes and returns continuously to the first point", () => {
    const loop = liftLoop(chair, 3, 1);
    expect(loop.line[0]).toEqual(loop.line.at(-1));
    expect(loop.at(loop.length)).toEqual(loop.at(0));
    expect(loop.at(-1)).toEqual(loop.at(loop.length - 1));
    const back = loop.length / 2;
    expect(loop.at(10).position[0]).toBeGreaterThan(-116);
    expect(loop.at(back + 10).position[0]).toBeLessThan(-116);
    expect(loop.at(11).position[2]).toBeGreaterThan(loop.at(10).position[2]);
    expect(loop.at(back + 11).position[2]).toBeLessThan(loop.at(back + 10).position[2]);
  });

  it("changes rendered elevation without changing timing", () => {
    const loop = liftLoop(chair, 3, 1);
    const steep = liftLoop(chair, 3, 1.5);
    expect(steep.length).toBe(loop.length);
    const [x, y, z] = loop.at(35).position;
    expect(steep.at(35).position).toEqual([x, y, z * 1.5]);
  });

  it("shares the static hardware, keeps picking references and moves chairs and gondolas", () => {
    const scene = createLiftScene(doc, { ground: () => 1685, pickable: true, beforeId: "labels" });
    const start = scene.frame(0);
    const next = scene.frame(1);
    expect(scene.moving).toBe(true);
    for (const layer of next) expect(layer.props).toMatchObject({ beforeId: "labels" });
    expect(instances(start, "terminal")).toHaveLength(3); // Eagle and the gondola share one station.
    const towers = instances(start, "tower");
    expect(towers).toHaveLength(4);
    expect(towers[0]?.position[2]).toBe(1700);
    expect(towers[0]?.scale[2]).toBeCloseTo(17 / 12);
    expect(instances(next, "tower")).toBe(towers);
    for (const [kind, lift] of [
      ["moving-chair", chair],
      ["moving-cabin", doc.lifts[1]],
    ] as const) {
      const first = instances(start, kind)[0]!;
      expect(first.of).toBe(lift);
      expect(instances(next, kind)[0]?.position).not.toEqual(first.position);
      expect(instances(scene.frame(0), kind)[0]?.position).toEqual(first.position);
    }
  });

  it("shares a station between stages and leaves short unnamed spurs as lines", () => {
    const spur: Lift3d = {
      ...chair,
      name: null,
      pylons: [],
      cable: [chair.cable[0]!, [-116, 51.0001, 1610]],
    };
    const next: Lift3d = { ...chair, stations: [chair.stations[1], [-116, 51.02, 2000]] };
    const frame = createLiftScene([chair, next, spur]).frame(0);
    expect(instances(frame, "terminal")).toHaveLength(3);
    expect(instances(frame, "rope")).toHaveLength(3);
    expect(instances(frame, "moving-chair").some((v) => v.of === spur)).toBe(false);
  });

  it("keeps parked vehicles fixed and avoids an animation clock for surface lifts", () => {
    const scene = createLiftScene(doc.lifts, { running: () => false });
    expect(scene.moving).toBe(false);
    expect(instances(scene.frame(0), "chair")).toBe(instances(scene.frame(4), "chair"));
    expect(instances(scene.frame(0), "cabin")).toBeDefined();
    const rope = createLiftScene([
      { ...chair, aerialway: "drag_lift" },
      { ...chair, cable: [] },
    ]);
    expect(rope.moving).toBe(false);
    expect(instances(rope.frame(0), "rope")).toHaveLength(1);
    expect(instances(rope.frame(0), "tower")).toBeUndefined();
  });
});
