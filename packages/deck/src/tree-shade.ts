import { SimpleMeshLayer } from "@deck.gl/mesh-layers";
import type { TileTrees } from "./trees";

/** A feathered contact shadow, independent of time of day. UVs run from -1 to 1. */
export class TreeShadeLayer extends SimpleMeshLayer<number> {
  static override layerName = "TreeShadeLayer";

  override getShaders() {
    const shaders = super.getShaders();
    return {
      ...shaders,
      inject: {
        ...shaders.inject,
        "fs:DECKGL_FILTER_COLOR": "color.a *= exp(-4.5 * dot(geometry.uv, geometry.uv));",
      },
    };
  }
}

export const shadeMesh = {
  attributes: {
    POSITION: { size: 3, value: new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,-1,0, 1,1,0, -1,1,0]) },
    TEXCOORD_0: { size: 2, value: new Float32Array([-1,-1, 1,-1, 1,1, -1,-1, 1,1, -1,1]) },
  },
};

/**
 * Fit the shade to the local hillside. Share samples on a roughly 50 m grid within
 * this tile. Only occupied cells need heights and adjacent cells share corners.
 */
export function shadeTransforms(trees: TileTrees, ground: (lng: number, lat: number) => number | null) {
  const step = 50;
  const north = step / 111320;
  const east = north / Math.max(0.05, Math.cos(trees.lngLat[1]! * Math.PI / 180));
  const heights = new Map<number, number | null>();
  const sample = (x: number, y: number) => {
    const key = y * 1_000_000 + x;
    if (!heights.has(key)) heights.set(key, ground(x * east, y * north));
    return heights.get(key);
  };

  return (i: number) => {
    const x = trees.lngLat[2 * i]! / east, y = trees.lngLat[2 * i + 1]! / north;
    const u = Math.floor(x), v = Math.floor(y);
    const sw = sample(u, v), se = sample(u + 1, v), nw = sample(u, v + 1), ne = sample(u + 1, v + 1);
    const r = trees.crown[i]! * 2.45;
    let dx = 0, dy = 0;
    if (sw != null && se != null && nw != null && ne != null) {
      // Derivatives of the bilinear height field, scaled by the radius of the shadow.
      dx = ((se - sw) * (1 - (y - v)) + (ne - nw) * (y - v)) * r / step;
      dy = ((nw - sw) * (1 - (x - u)) + (ne - se) * (x - u)) * r / step;
    }
    return [r, 0, dx, 0, 0, r, dy, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  };
}
