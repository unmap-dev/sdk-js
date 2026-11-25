import area from "./us-service-area.json";

/**
 * Whether a WGS84 point is inside the United States geocoding service area.
 *
 * Built from `pipeline/geocoding/masks/us-mask.json` (US Census Bureau `cb_2024_us_state_500k`,
 * public domain, with a sea strip of at least 0.02 degrees, minus Natural Earth 10m Canada and
 * Mexico; `pipeline/geocoding/masks/build-us-mask.sh`), simplified at 0.01 degrees for the
 * Worker bundle (`ogr2ogr -simplify 0.01`, 8,704 vertices). The simplification can move the edge
 * by up to about 1 km, so near the Canadian border the gateway asks the Canadian mask first
 * (`countryForPoint` in apps/gateway/src/service-area.ts): a point either mask could claim is
 * Canada's, as it was before the US was released.
 *
 * This is where US geocoding will try to answer a point, not a statement of address coverage:
 * the served US corpus has street addresses in ten metros and place names nationwide
 * (docs/decisions/2026-11-24-us-metro-geocoder.md).
 *
 * Kept off the package root for the same reason as the Canadian mask: it would otherwise land in
 * every browser bundle of the geocoding client.
 */
type Ring = readonly (readonly [number, number])[];

const BBOX = area.bbox as unknown as readonly [number, number, number, number];
const POLYGONS = area.polygons as unknown as readonly (readonly Ring[])[];

function ringContains(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  let previousIndex = ring.length - 1;
  for (let index = 0; index < ring.length; index++) {
    const current = ring[index];
    const previous = ring[previousIndex];
    if (current && previous) {
      const [xi, yi] = current;
      const [xj, yj] = previous;
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    previousIndex = index;
  }
  return inside;
}

/** True when US geocoding will try to answer this point. False for non-finite input. */
export function inUnitedStatesServiceArea(lng: number, lat: number): boolean {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
  const [west, south, east, north] = BBOX;
  if (lng < west || lng > east || lat < south || lat > north) return false;
  for (const polygon of POLYGONS) {
    const shell = polygon[0];
    if (!shell || !ringContains(lng, lat, shell)) continue;
    let inHole = false;
    for (let hole = 1; hole < polygon.length; hole++) {
      const interior = polygon[hole];
      if (interior && ringContains(lng, lat, interior)) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return true;
  }
  return false;
}
