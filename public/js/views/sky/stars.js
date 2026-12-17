// Stars from the Yale Bright Star Catalogue (to magnitude 6.5), judged by the
// same rule as satellites: magnitude after extinction against the limiting magnitude.

import * as THREE from 'three';
import { GLSL_BRIGHTNESS } from '../../core/brightness.js';
import { precessionAngle } from '../../core/astro.js';
import { GLSL_VIEW, GLSL_DOT, GLSL_DOT_FRAG } from './glsl.js';

export const STAR_CATALOGUE_LIMIT = 6.5;

/**
 * Parse bsc5.bin (see tools/sky-stars.mjs) into J2000 unit vectors. The shader
 * precesses them to the displayed date so they share the core's frame.
 * @returns {{count:number, star:Float32Array (x,y,z,mag), bv:Float32Array}}
 */
export function parseStars(buffer) {
  const dv = new DataView(buffer);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'YBS1') throw new Error('star catalogue: bad file');
  const count = dv.getUint32(4, true);
  const star = new Float32Array(count * 4);
  const bv = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const o = 8 + i * 8;
    const ra = dv.getUint16(o, true) / 65536 * 2 * Math.PI;
    const dec = dv.getInt16(o + 2, true) / 32767 * Math.PI / 2;
    star[i * 4] = Math.cos(dec) * Math.cos(ra);
    star[i * 4 + 1] = Math.cos(dec) * Math.sin(ra);
    star[i * 4 + 2] = Math.sin(dec);
    star[i * 4 + 3] = dv.getInt16(o + 4, true) / 100;
    bv[i] = dv.getInt16(o + 6, true) / 1000;
  }
  return { count, star, bv };
}

const vert = /* glsl */ `
${GLSL_VIEW}
${GLSL_BRIGHTNESS}
${GLSL_DOT}
uniform float uStarLimit;
uniform float uStarPrecession;
in vec4 aStar;     // J2000 equatorial unit vector, V magnitude
in float aBV;      // B-V colour index
out vec4 vColor;
out float vSize;

vec3 precessStar(vec3 p) {
  const float eps = 0.4090928042;
  float ce = cos(eps), se = sin(eps), cp = cos(uStarPrecession), sp = sin(uStarPrecession);
  float ey = ce * p.y + se * p.z, ez = -se * p.y + ce * p.z;
  float ry = sp * p.x + cp * ey;
  return vec3(cp * p.x - sp * ey, ce * ry - se * ez, se * ry + ce * ez);
}

vec3 bvColour(float bv) {
  // blue-white O/B stars through white, yellow, orange to red M stars
  vec3 c = mix(vec3(0.66, 0.76, 1.0), vec3(0.92, 0.94, 1.0), smoothstep(-0.3, 0.3, bv));
  c = mix(c, vec3(1.0, 0.95, 0.84), smoothstep(0.3, 0.8, bv));
  c = mix(c, vec3(1.0, 0.80, 0.58), smoothstep(0.8, 1.6, bv));
  return c;
}

void main() {
  gl_Position = SKY_OFF; gl_PointSize = 0.0; vColor = vec4(0.0); vSize = 0.0;
  vec3 enu = skyToEnu(precessStar(aStar.xyz));
  if (enu.z <= 0.0) return;
  float mag = aStar.w + SKY_EXT_K * (skyAirmass(asin(enu.z)) - 1.0);
  if (mag > uStarLimit) return;
  vec4 clip = skyProject(enu);
  if (clip.w <= 0.0) return;
  vec2 dot2 = skyDot(mag, uStarLimit);
  // the eye sees colour only in the brighter stars
  float sat = 0.25 + 0.55 * smoothstep(4.0, 0.0, mag);
  vColor = vec4(mix(vec3(1.0), bvColour(aBV), sat), dot2.y);
  vSize = dot2.x;
  gl_PointSize = dot2.x;
  gl_Position = clip;
}
`;

const frag = /* glsl */ `
${GLSL_DOT_FRAG}
in vec4 vColor;
in float vSize;
out vec4 fragColor;
void main() {
  fragColor = vec4(vColor.rgb, vColor.a * skyDotMask(vSize));
}
`;

export function createStars(uniforms, data) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('aStar', new THREE.BufferAttribute(data.star, 4));
  geo.setAttribute('aBV', new THREE.BufferAttribute(data.bv, 1));
  geo.setDrawRange(0, data.count);
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: { ...uniforms, uStarLimit: { value: 6 }, uStarPrecession: { value: precessionAngle(Date.now()) } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 1;
  return { points, uniforms: mat.uniforms, dispose() { geo.dispose(); mat.dispose(); } };
}
