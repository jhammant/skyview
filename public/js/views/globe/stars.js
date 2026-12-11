// A faint, cheap backdrop of stars: a decorative random field (not a star
// catalogue), drawn very dim so it never competes with the satellites.
import * as THREE from 'three';

const VERT = /* glsl */ `
in float aBright;
uniform float uDpr;
out float vB;
void main() {
  vB = aBright;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = (aBright > 0.6 ? 2.0 : 1.4) * uDpr;
}`;
const FRAG = /* glsl */ `
in float vB;
out vec4 fragColor;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = (1.0 - smoothstep(0.4, 1.0, r)) * vB;
  fragColor = linearToOutputTexel(vec4(vec3(0.75, 0.8, 0.9) * a, 1.0));
}`;

export function createStars(count = 1600, radius = 80) {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pos = new Float32Array(count * 3);
  const bright = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const z = rnd() * 2 - 1, t = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    pos[i * 3] = s * Math.cos(t) * radius; pos[i * 3 + 1] = z * radius; pos[i * 3 + 2] = s * Math.sin(t) * radius;
    // Many faint, few bright (roughly like the magnitude distribution).
    bright[i] = 0.05 + 0.55 * Math.pow(rnd(), 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aBright', new THREE.BufferAttribute(bright, 1));
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uDpr: { value: 1 } }, depthWrite: false, depthTest: true, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = -10;
  return { points, setDpr(d) { mat.uniforms.uDpr.value = d; }, dispose() { geo.dispose(); mat.dispose(); } };
}
