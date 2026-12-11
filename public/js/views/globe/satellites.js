// Every satellite in the fleet as one THREE.Points draw. Positions come from
// GLSL_ORBIT on the GPU; the CPU only updates a few uniforms per frame.
import * as THREE from 'three';
import { GLSL_ORBIT, MAX_SHELLS, MAX_CONSTELLATIONS } from '../../core/orbits.js';

const VERT = /* glsl */ `
${GLSL_ORBIT}
#define MAX_CONS ${MAX_CONSTELLATIONS}
in vec4 aSat;
uniform mat3 uEciToScene;
uniform vec3 uSunEci;
uniform vec3 uConColor[MAX_CONS];
uniform float uSize;        // device pixels
uniform float uEnergy;      // light per satellite (already divided by the dot's area)
uniform float uShadowGain;  // how much of that a satellite in Earth's shadow keeps
out vec3 vCol;
void main() {
  if (skyActive(aSat) < 0.5) {
    // Switched off: park outside clip space so it costs no fragments.
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vCol = vec3(0.0);
    return;
  }
  vec3 r = skySatEci(aSat);
  float lit = skySunlit(r, uSunEci);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(uEciToScene * r, 1.0);
  gl_PointSize = uSize;
  vCol = uConColor[skyConstellation(aSat)] * (uEnergy * mix(uShadowGain, 1.0, lit));
}`;

const FRAG = /* glsl */ `
uniform float uSoft;  // 0 = flat square-ish dot (tiny points), 1 = soft round dot
in vec3 vCol;
out vec4 fragColor;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0 && uSoft > 0.0) discard;
  float w = mix(1.0, (1.0 - r2) * (1.0 - r2) * 3.4, uSoft);
  fragColor = vec4(vCol * w, 1.0);
}`;

/**
 * @param fleet  from buildFleet
 */
export function createSatellites(fleet) {
  const geo = new THREE.BufferGeometry();
  // Uploaded once. Nothing on the CPU ever touches it again.
  const attr = new THREE.BufferAttribute(fleet.attrs, 4);
  attr.setUsage(THREE.StaticDrawUsage);
  geo.setAttribute('aSat', attr);
  geo.setDrawRange(0, fleet.count);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);

  const colors = new Float32Array(MAX_CONSTELLATIONS * 3);
  fleet.constellations.forEach((c, i) => {
    // Catalogue colours are sRGB; the HDR pass works in linear light.
    const col = new THREE.Color().setRGB(c.color[0], c.color[1], c.color[2], THREE.SRGBColorSpace);
    colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
  });

  const uniforms = {
    uShellA: { value: new Float32Array(MAX_SHELLS * 4) },
    uShellB: { value: new Float32Array(MAX_SHELLS * 4) },
    uDeploy: { value: 0 },
    uEciToScene: { value: new THREE.Matrix3() },
    uSunEci: { value: new THREE.Vector3(1, 0, 0) },
    uConColor: { value: colors },
    uSize: { value: 2 },
    uEnergy: { value: 1 },
    uShadowGain: { value: 0.1 },
    uSoft: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms,
    transparent: true, depthTest: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendEquation: THREE.AddEquation,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 1;

  return {
    points,
    uniforms,
    /** The reuse object for shellUniforms(fleet, state, reuse). */
    shellBuffers: { a: uniforms.uShellA.value, b: uniforms.uShellB.value },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

// Tone-mapping pass: the satellites are summed in a half-float buffer, then
// laid over the Earth with a curve that keeps each constellation's hue and
// never clips, so a million satellites read as glowing structure, not a white disc.
const COMP_VERT = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMP_FRAG = /* glsl */ `
uniform sampler2D uHdr;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec3 x = texture(uHdr, vUv).rgb;
  float m = max(max(x.r, x.g), x.b);
  vec3 c = m > 1e-5 ? x * ((1.0 - exp(-m)) / m) : vec3(0.0);
  // A gentle push toward white only where it is extremely dense.
  c = mix(c, vec3(1.0 - exp(-m)), smoothstep(2.0, 12.0, m) * 0.35);
  fragColor = linearToOutputTexel(vec4(c, 1.0));
}`;

export function createComposite() {
  const geo = new THREE.PlaneGeometry(2, 2);
  const uniforms = { uHdr: { value: null } };
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: COMP_VERT, fragmentShader: COMP_FRAG, uniforms,
    depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return { scene, camera, uniforms, dispose() { geo.dispose(); mat.dispose(); } };
}
