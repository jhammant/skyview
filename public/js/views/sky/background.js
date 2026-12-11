// The sky behind the stars: daylight, twilight, night, light pollution and
// moonlight, the Sun's disc when it is up, the ground, the horizon and
// (whole-sky disc) the rim.
// One full-screen triangle; every pixel is turned back into a direction.

import * as THREE from 'three';
import { GLSL_VIEW } from './glsl.js';

const vert = /* glsl */ `
out vec2 vNdc;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0;
  vNdc = p;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// Shared with the Moon's disc (moon.js), so the unlit limb shows the very sky behind it.
export const GLSL_SKY = /* glsl */ `
uniform vec3 uSunEnu;      // unit vector to the Sun (ENU)
uniform float uSunAltDeg;
uniform float uDark;       // the site's dark-sky limit (light pollution)
uniform vec2 uRes;         // drawing-buffer pixels
uniform vec3 uMoonEnu;     // unit vector to the Moon (ENU)
uniform float uMoonUp;     // 1 when the Moon is above the horizon
uniform float uMoonLift;   // moonlit sky at the zenith, linear display units (from moonSkyNl)
uniform float uMoonGlow;   // the Moon's brightness relative to full, for its halo

// Pixel (NDC) back to a sky direction. Returns false off the whole-sky disc.
// pxAng: radians per pixel here.
bool skyDirAt(vec2 ndc, out vec3 d, out float pxAng) {
  if (uProj == 0) {
    vec3 c = vec3(ndc.x / uScale.x, ndc.y / uScale.y, 1.0);
    d = normalize(uCamR * c.x + uCamU * c.y + uCamF * c.z);
    pxAng = 2.0 / (uScale.y * uRes.y) / dot(c, c);
    return true;
  }
  vec2 q = vec2(ndc.x / uScale.x, ndc.y / uScale.y);
  float r = length(q);
  pxAng = 1.5707963 * 2.0 / (uScale.y * uRes.y);
  float alt = 1.5707963 * (1.0 - r);
  vec2 h = r > 1e-6 ? q / r : vec2(0.0, 1.0);
  d = vec3(-h.x * cos(alt), h.y * cos(alt), sin(alt));
  return r <= 1.0;
}

// Linear sky light in direction d (no Sun disc, no ground): twilight, night,
// light pollution, moonlight and the glow round the Moon.
vec3 skyLinear(vec3 d) {
  float altD = degrees(asin(clamp(d.z, -1.0, 1.0)));
  float h = uSunAltDeg;

  // How bright the Sun leaves the sky: 1 by day, falling about tenfold for every
  // 5.5 degrees the Sun sinks (civil, nautical, astronomical twilight).
  float lum = h >= 0.0 ? 1.0 : exp(h * 0.42);
  float horiz = exp(-max(altD, 0.0) / 12.0);
  vec2 hd = d.xy / max(length(d.xy), 1e-5);
  vec2 hs = uSunEnu.xy / max(length(uSunEnu.xy), 1e-5);
  float toward = 0.5 + 0.5 * dot(hd, hs);       // 1 under the Sun, 0 opposite
  float warm = smoothstep(12.0, -1.0, h) * smoothstep(-16.0, -4.0, h) * pow(toward, 4.0) * horiz;

  vec3 day = mix(vec3(0.10, 0.24, 0.62), vec3(0.50, 0.62, 0.80), horiz);
  vec3 sky = mix(day, vec3(1.0, 0.48, 0.18), warm * 0.85);
  // the sunward horizon stays bright longest in twilight
  float boost = h < 0.0 ? 1.0 + 5.0 * pow(toward, 3.0) * horiz : 1.0;
  vec3 lin = sky * lum * boost;

  // Moonless night sky (airglow and starlight) and artificial light, which
  // grows toward the horizon. Tied to the site's dark-sky limit.
  lin += vec3(0.0006, 0.0008, 0.0016);
  float lp = 0.0012 * (pow(10.0, 0.4 * max(0.0, 7.0 - uDark)) - 1.0);
  lin += vec3(1.0, 0.72, 0.45) * lp * (0.6 + 3.0 * horiz);

  // Moonlight: the whole sky turns grey-blue (scattered moonlight is blue, like
  // daylight), a little brighter low down, plus the glow close to the Moon.
  if (uMoonUp > 0.5) {
    lin += vec3(0.52, 0.70, 1.0) * uMoonLift * (0.85 + 0.6 * horiz);
    float ang = degrees(acos(clamp(dot(d, uMoonEnu), -1.0, 1.0)));
    lin += vec3(0.85, 0.88, 0.95) * uMoonGlow * (0.035 * exp(-ang / 1.5) + 0.012 * exp(-ang / 8.0));
  }
  return lin;
}

vec3 skyEncode(vec3 lin) { return pow(clamp(lin, 0.0, 1.0), vec3(1.0 / 2.2)); }
`;

const frag = /* glsl */ `
${GLSL_VIEW}
${GLSL_SKY}
in vec2 vNdc;
out vec4 fragColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec3 d;
  float pxAng;             // radians per pixel here, for one-pixel lines
  if (!skyDirAt(vNdc, d, pxAng)) {
    float r = length(vec2(vNdc.x / uScale.x, vNdc.y / uScale.y));
    float rim = 1.0 - smoothstep(0.0, 1.5, (r - 1.0) * uScale.y * uRes.y * 0.5);
    fragColor = vec4(mix(vec3(0.02, 0.025, 0.04), vec3(0.32, 0.36, 0.44), rim), 1.0);
    return;
  }
  float alt = asin(clamp(d.z, -1.0, 1.0));
  float altD = degrees(alt);
  float h = uSunAltDeg;
  float lum = h >= 0.0 ? 1.0 : exp(h * 0.42);
  float lp = 0.0012 * (pow(10.0, 0.4 * max(0.0, 7.0 - uDark)) - 1.0);
  vec3 lin = skyLinear(d);

  // the Sun's disc and the bright sky round it, only while it is up
  if (h > -1.0) {
    float ang = acos(clamp(dot(d, uSunEnu), -1.0, 1.0));
    float rad = max(radians(0.267), 2.5 * pxAng);
    float above = smoothstep(-1.0, 0.5, h);
    lin += above * (vec3(1.0, 0.92, 0.78) * (0.5 * exp(-degrees(ang) / 3.0) + 0.15 * exp(-degrees(ang) / 15.0)));
    lin = mix(lin, vec3(1.6, 1.5, 1.3), above * (1.0 - smoothstep(rad - pxAng, rad + pxAng, ang)));
  }

  if (uProj == 1) {
    // faint altitude rings at 30 and 60 degrees
    float ring = 0.0;
    for (int i = 1; i <= 2; i++) {
      float dr = abs(altD - 30.0 * float(i)) / degrees(pxAng);
      ring = max(ring, 1.0 - smoothstep(0.3, 1.2, dr));
    }
    lin += vec3(0.010, 0.012, 0.018) * ring;
  }

  if (alt < 0.0) {
    // the ground: a dark band, faintly lit by whatever lights the sky (moonlight included)
    vec3 g = vec3(0.30, 0.32, 0.26) * (0.10 * lum + 0.5 * uMoonLift * uMoonUp) + vec3(0.0004) + vec3(1.0, 0.72, 0.45) * lp * 0.5;
    float edge = 1.0 - smoothstep(0.5, 1.5, -alt / pxAng);
    lin = mix(g, lin * 0.5, edge * 0.6);
  }

  vec3 col = skyEncode(lin);
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // dither the slow gradients
  fragColor = vec4(col, 1.0);
}
`;

/** Uniforms read by GLSL_SKY; the caller merges them into its shared set. */
export function skyUniforms() {
  return {
    uSunEnu: { value: new THREE.Vector3(0, 0, -1) },
    uSunAltDeg: { value: -90 },
    uDark: { value: 6.5 },
    uMoonEnu: { value: new THREE.Vector3(0, 0, -1) },
    uMoonUp: { value: 0 },
    uMoonLift: { value: 0 },
    uMoonGlow: { value: 0 },
  };
}

export function createBackground(uniforms) {
  const geo = new THREE.BufferGeometry();
  geo.setDrawRange(0, 3);
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vert,
    fragmentShader: frag,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  return { mesh, uniforms: mat.uniforms, dispose() { geo.dispose(); mat.dispose(); } };
}
