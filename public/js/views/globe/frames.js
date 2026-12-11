// Frame conversions for the globe view.
//
// The core works in ECI (z = north pole, x = vernal equinox). three.js is y-up,
// so the scene uses (x, z, -y). In the default Earth-fixed view the scene is
// ECEF in those axes: longitude 0 lies along +x, the north pole along +y and
// 90° E along -z, which is exactly how three's SphereGeometry lays an
// equirectangular map, so the NASA textures need no extra rotation.
// In the space-fixed ("Earth turning") view the scene is ECI in those axes and
// the Earth group is turned by GMST about +y.

import { DEG } from '../../core/astro.js';

/** Unit vector (scene axes, Earth-fixed) for a latitude/longitude in degrees. */
export function latLonToScene(latDeg, lonDeg, out) {
  const la = latDeg * DEG, lo = lonDeg * DEG;
  return out.set(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
}

/** Latitude/longitude (degrees) of a point given in Earth-fixed scene axes. */
export function sceneToLatLon(v) {
  const r = Math.hypot(v.x, v.y, v.z) || 1;
  return { lat: Math.asin(v.y / r) / DEG, lon: Math.atan2(-v.z, v.x) / DEG };
}

/**
 * Matrix that takes an ECI vector into the scene.
 * Earth-fixed: S · Rz(-gmst). Space-fixed: S. S swaps (x, y, z) -> (x, z, -y).
 * @param {import('three').Matrix3} out
 */
export function eciToSceneMatrix(gmstRad, earthFixed, out) {
  const g = earthFixed ? gmstRad : 0;
  const c = Math.cos(g), s = Math.sin(g);
  return out.set(
    c, s, 0,
    0, 0, 1,
    s, -c, 0,
  );
}
