// GLSL shared by every layer of the ground view: the observer frame, the two
// projections, and the one magnitude-to-dot rule that stars and satellites share.
//
// Directions are "ENU" vectors: x = east, y = north, z = up (unit length).

import { GLSL_ORBIT } from '../../core/orbits.js';

export const GLSL_VIEW = /* glsl */ `
uniform vec3 uObs;            // observer position, ECI, Earth radii
uniform vec3 uEast, uNorth, uUp;
uniform int uProj;            // 0 look around (perspective), 1 whole sky (fisheye disc)
uniform vec3 uCamR, uCamU, uCamF; // look-around camera axes (ENU): right, up, forward
uniform vec2 uScale;          // look: 1/tan(half field) per axis; whole sky: disc radius in clip units per axis
uniform float uPx;            // device pixels per CSS pixel
uniform float uDotCap;        // largest dot, CSS px: 8 for the eye, small for a camera (a sensor records points, not discs)

const vec4 SKY_OFF = vec4(2.0, 2.0, 2.0, 1.0); // outside the clip volume: nothing is drawn

vec3 skyToEnu(vec3 eciDir) { return vec3(dot(eciDir, uEast), dot(eciDir, uNorth), dot(eciDir, uUp)); }

// Clip-space position of an ENU direction. w <= 0 means it is behind the look-around camera.
// Whole sky: azimuthal equidistant, zenith in the centre, horizon at the rim,
// north at the top and east on the LEFT (the sky as seen lying on your back, head to the north).
vec4 skyProject(vec3 d) {
  if (uProj == 0) {
    return vec4(dot(d, uCamR) * uScale.x, dot(d, uCamU) * uScale.y, 0.0, dot(d, uCamF));
  }
  float r = acos(clamp(d.z, -1.0, 1.0)) / 1.5707963;
  float hl = length(d.xy);
  vec2 h = hl > 1e-6 ? d.xy / hl : vec2(0.0, 1.0);
  return vec4(-h.x * r * uScale.x, h.y * r * uScale.y, 0.0, 1.0);
}
`;

// One rule for every point of light. d = limiting magnitude - magnitude.
// Returns (diameter in device pixels, opacity). The opacity fades to zero over the
// last half magnitude above the limit, so nothing pops in or out.
export const GLSL_DOT = /* glsl */ `
vec2 skyDot(float mag, float limit) {
  float d = limit - mag;
  float dd = max(d, 0.0);
  float size = clamp(1.25 + 0.3 * dd + 0.1 * dd * dd, 1.25, uDotCap) * uPx;
  float alpha = clamp(0.12 + 0.17 * d, 0.0, 1.0) * clamp(d * 2.0, 0.0, 1.0);
  return vec2(size, alpha);
}
`;

// Round dot with a soft one-pixel edge; tiny dots stay solid pixels.
export const GLSL_DOT_FRAG = /* glsl */ `
float skyDotMask(float sizePx) {
  if (sizePx < 2.5) return 1.0;
  float r = length(gl_PointCoord - 0.5) * sizePx;
  return 1.0 - smoothstep(0.5 * sizePx - 1.2, 0.5 * sizePx, r);
}
`;

// Satellite state shared by the drawing and the counting shaders (needs GLSL_ORBIT,
// GLSL_BRIGHTNESS and GLSL_VIEW first). Returns false if below the horizon.
export const GLSL_SAT = /* glsl */ `
uniform vec3 uSun;            // unit vector to the Sun, ECI
bool skySatSeen(vec3 r, float stdMag, out vec3 enu, out float lit, out float mag) {
  vec3 dv = r - uObs;
  float range = length(dv);
  vec3 dir = dv / range;
  enu = skyToEnu(dir);
  lit = 0.0;
  mag = 99.0;
  if (enu.z <= 0.0) return false;
  lit = skySunlit(r, uSun);
  if (lit >= 0.5) {
    // Sunlit or not is decided at the middle of the core's shadow ramp, which sits on
    // the same hard edge evaluateSky uses, so the picture and the counts agree exactly.
    // phase angle at the satellite between the Sun and the observer
    float ph = acos(clamp(-dot(dir, uSun), -1.0, 1.0));
    mag = skyApparentMag(stdMag, range, ph, asin(enu.z));
  }
  return true;
}
`;

// The core's skySatEci, evaluated with a second set of shell angles (the previous
// frame's), so camera trails can join where a satellite was to where it is.
// Taken from the core text so the orbit maths cannot drift apart.
const eciFn = GLSL_ORBIT.match(/vec3 skySatEci\(vec4 sat\) \{[\s\S]*?\n\}/);
if (!eciFn) throw new Error('sky view: skySatEci not found in GLSL_ORBIT');
export const GLSL_ORBIT_PREV = 'vec4 skyShellAPrev(int i) { return texelFetch(uShells, ivec2(i, 2), 0); }\n'
  + eciFn[0].replace('skySatEci(', 'skySatEciPrev(').replace('skyShellA(', 'skyShellAPrev(') + '\n';

/** Mirror of skyProject in JavaScript, for labels. Returns CSS pixels, or null if not drawable. */
export function projectEnu(view, e, n, u, out) {
  const { width: w, height: h } = view;
  let x, y;
  if (view.proj === 0) {
    const z = e * view.camF[0] + n * view.camF[1] + u * view.camF[2];
    if (z <= 1e-4) return null;
    x = (e * view.camR[0] + n * view.camR[1] + u * view.camR[2]) * view.scale[0] / z;
    y = (e * view.camU[0] + n * view.camU[1] + u * view.camU[2]) * view.scale[1] / z;
  } else {
    const r = Math.acos(Math.max(-1, Math.min(1, u))) / (Math.PI / 2);
    const hl = Math.hypot(e, n) || 1;
    x = -e / hl * r * view.scale[0];
    y = n / hl * r * view.scale[1];
  }
  out.x = (x * 0.5 + 0.5) * w;
  out.y = (0.5 - y * 0.5) * h;
  return out;
}
