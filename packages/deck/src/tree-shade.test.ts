import { describe, expect, it, vi } from "vitest";
import { shadeTransforms } from "./tree-shade";
import { placeTrees, tileAt } from "./trees";

const trees = placeTrees(tileAt(-72.79, 43.61), new Uint8Array([1]), 1);

describe("tree shade", () => {
  it("fits a slope in metres and reuses the four corner heights", () => {
    const metres = 111320 * Math.cos(trees.lngLat[1]! * Math.PI / 180);
    const ground = vi.fn((x: number, y: number) => (x + 72.79) * metres * 0.3 - (y - 43.61) * 111320 * 0.5);
    const transform = shadeTransforms(trees, ground);
    const matrix = transform(0);
    expect(matrix[2]! / matrix[0]!).toBeCloseTo(0.3, 6);
    expect(matrix[6]! / matrix[5]!).toBeCloseTo(-0.5, 6);
    expect(transform(0)).toEqual(matrix);
    expect(ground).toHaveBeenCalledTimes(4);
  });

  it("keeps the shade level when a corner of the terrain is missing", () => {
    const matrix = shadeTransforms(trees, () => null)(0);
    expect(matrix[2]).toBe(0);
    expect(matrix[6]).toBe(0);
  });
});
