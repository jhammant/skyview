// The Moon's disc, drawn over everything else (stars, satellites and camera trails
// do not show through it).
//
// Each pixel of a small quad round the Moon is turned back into a sky direction,
// and the Moon is shaded there as a sphere lit from the Sun's direction. Because
// the lighting is worked out on the sky and only then projected, the bright limb,
// the half-ellipse terminator and the horns point the right way in both
// projections and at every view orientation, with no special cases.

import * as THREE from 'three';
import { GLSL_VIEW } from './glsl.js';
import { GLSL_SKY } from './background.js';

// The main maria, so a full Moon is not a blank disc: selenographic latitude and
// longitude (east positive, toward Mare Crisium), an approximate radius (degrees)
// and a weight. Large irregular seas are several overlapping patches. Shading only,
// soft-edged and low in contrast: a hint of the familiar face, not a map.
const MARIA = [
  [22, -58, 14, 0.8], [8, -50, 12, 0.7], [-3, -40, 9, 0.6], [30, -40, 10, 0.6],  // Oceanus Procellarum
  [35, -18, 15, 1.0], [27, -5, 8, 0.6],                                          // Imbrium
  [27, 18, 10, 1.0], [8, 30, 12, 1.0], [2, 22, 6, 0.6],                          // Serenitatis, Tranquillitatis
  [17, 59, 8, 1.0], [-6, 52, 10, 0.8], [-15, 35, 5, 0.7],                        // Crisium, Fecunditatis, Nectaris
  [-20, -16, 10, 0.8], [-10, -22, 8, 0.6], [-24, -39, 6, 0.8],                   // Nubium, Cognitum, Humorum
  [57, -25, 6, 0.45], [58, 0, 6, 0.45], [57, 25, 6, 0.45],                       // Frigoris, a thin band
];
const D = Math.PI / 180;
const mariaGlsl = MARIA.map(([la, lo, r, w]) => {
  // body frame: x toward the Earth, y toward lunar east, z lunar north
  const v = [Math.cos(la * D) * Math.cos(lo * D), Math.cos(la * D) * Math.sin(lo * D), Math.sin(la * D)];
  return `vec4(${v.map((x) => x.toFixed(5)).join(', ')}, ${(r * D).toFixed(5)})`;
}).join(',\n  ');
const mariaWeights = MARIA.map((m) => m[3].toFixed(2)).join(', ');

const vert = /* glsl */ `
${GLSL_VIEW}
${GLSL_SKY}
uniform float uMoonBoxPx;   // half-size of the quad round the Moon, device pixels
uniform float uMoonShow;    // 1 if any of the disc is above the horizon
out vec2 vNdc;
void main() {
  gl_Position = SKY_OFF;
  vNdc = vec2(0.0);
  if (uMoonShow < 0.5) return;
  vec4 c = skyProject(uMoonEnu);
  if (c.w <= 0.0) return;
  int i = gl_VertexID;
  vec2 corner = vec2((i == 1 || i == 3 || i == 4) ? 1.0 : -1.0, (i == 2 || i == 4 || i == 5) ? 1.0 : -1.0);
  vec2 p = c.xy / c.w + corner * uMoonBoxPx * 2.0 / uRes;
  vNdc = p;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const frag = /* glsl */ `
${GLSL_VIEW}
${GLSL_SKY}
uniform float uMoonRad;     // drawn angular radius, radians (real size, or a floor of a few pixels)
uniform vec3 uMoonNorth;    // lunar north (about the ecliptic pole) and lunar east, ENU
uniform vec3 uMoonEast;
uniform float uMoonDay;     // 1 at night, lower by day: a pale disc against a bright sky
uniform float uEarthshine;  // light on the night side from a sunlit Earth (strong near new Moon)
in vec2 vNdc;
out vec4 fragColor;

const vec4 MARIA[${MARIA.length}] = vec4[](
  ${mariaGlsl}
);
const float MARIA_W[${MARIA.length}] = float[](${mariaWeights});

void main() {
  vec3 d; float pxAng;
  if (!skyDirAt(vNdc, d, pxAng) || d.z < 0.0) discard;   // below the horizon: the ground hides it
  vec3 m = uMoonEnu;
  float cosA = dot(d, m);
  // small angles: acos(dot) loses ~0.02° in single precision, which is many pixels
  // when zoomed in on a 0.5° disc; the chord is exact
  float ang = 2.0 * asin(min(length(d - m) * 0.5, 1.0));
  float cover = 1.0 - smoothstep(uMoonRad - 0.6 * pxAng, uMoonRad + 0.6 * pxAng, ang);
  if (cover <= 0.0) discard;

  // Point on the visible hemisphere and its outward normal.
  vec3 V = -m;                                   // from the Moon toward the observer
  vec3 p = (d - cosA * m) / sin(uMoonRad);       // across the disc, 0 at the centre, 1 at the limb
  p *= min(1.0, 0.9999 / max(length(p), 1e-6));  // the antialiased rim samples just outside
  float r2 = min(dot(p, p), 1.0);
  vec3 n = p + sqrt(1.0 - r2) * V;

  // Lommel-Seeliger reflection: the Moon shows almost no limb darkening, so a full
  // Moon is evenly bright and a crescent is brightest along its limb.
  float mu0 = dot(n, uSunEnu);
  float mu = max(dot(n, V), 0.05);
  float lit = mu0 > 0.0 ? min(2.0 * mu0 / (mu0 + mu), 1.5) : 0.0;
  lit *= smoothstep(-0.01, 0.05, mu0);           // a slightly soft terminator

  // maria: darker plains, fixed to the Moon's own frame
  vec3 nb = vec3(dot(n, V), dot(n, uMoonEast), dot(n, uMoonNorth));
  float dark = 0.0;
  for (int i = 0; i < ${MARIA.length}; i++) {
    float a = 2.0 * asin(min(length(nb - MARIA[i].xyz) * 0.5, 1.0));
    dark += MARIA_W[i] * (1.0 - smoothstep(MARIA[i].w * 0.25, MARIA[i].w * 1.35, a));
  }
  float albedo = mix(1.0, 0.74, min(dark, 1.0));

  vec3 moon = vec3(0.95, 0.92, 0.86) * 0.82 * lit * albedo * uMoonDay;
  moon += vec3(0.55, 0.62, 0.75) * uEarthshine * albedo * (1.0 - smoothstep(0.0, 0.08, mu0));
  fragColor = vec4(skyEncode(skyLinear(d) + moon), cover);
}
`;

export function createMoon(uniforms) {
  const geo = new THREE.BufferGeometry();
  geo.setDrawRange(0, 6);
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      ...uniforms,
      uMoonBoxPx: { value: 8 },
      uMoonShow: { value: 0 },
      uMoonRad: { value: 0.0045 },
      uMoonNorth: { value: new THREE.Vector3(0, 0, 1) },
      uMoonEast: { value: new THREE.Vector3(1, 0, 0) },
      uMoonDay: { value: 1 },
      uEarthshine: { value: 0 },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, uniforms: mat.uniforms, dispose() { geo.dispose(); mat.dispose(); } };
}
