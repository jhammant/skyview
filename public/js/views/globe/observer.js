// The reader's place on the globe: a marker, and rings on the ground showing
// how far away a satellite can be and still be above their horizon.
import * as THREE from 'three';
import { RE_KM } from '../../core/astro.js';

/** Earth-central angle (radians) from an observer to the edge of their horizon for a satellite at altKm. */
export function horizonAngle(altKm) {
  return Math.acos(RE_KM / (RE_KM + altKm));
}

const RING_VERT = /* glsl */ `
in float aSide;
in float aAlong;
in vec3 aOut;
uniform float uHalfPx;      // half the line width, device pixels
uniform float uInvFocal;    // 1 / focal length in device pixels
out float vAlong;
out float vSide;
void main() {
  vAlong = aAlong;
  vSide = aSide;
  // Constant width on screen: convert pixels to world units at this vertex's depth.
  float depth = -(modelViewMatrix * vec4(position, 1.0)).z;
  vec3 p = normalize(position + aOut * (aSide * uHalfPx * depth * uInvFocal)) * 1.0025;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uDashes;      // 0 = solid
in float vAlong;
in float vSide;
out vec4 fragColor;
void main() {
  float a = uOpacity * (1.0 - smoothstep(0.55, 1.0, abs(vSide)));
  if (uDashes > 0.0) a *= step(0.45, fract(vAlong * uDashes));
  fragColor = linearToOutputTexel(vec4(uColor * a, a));
}`;

function ringGeometry(angle, segments = 256) {
  const pos = new Float32Array((segments + 1) * 2 * 3);
  const out = new Float32Array((segments + 1) * 2 * 3);
  const side = new Float32Array((segments + 1) * 2);
  const along = new Float32Array((segments + 1) * 2);
  const sa = Math.sin(angle), ca = Math.cos(angle);
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    const ct = Math.cos(t), st = Math.sin(t);
    for (let k = 0; k < 2; k++) {
      const j = i * 2 + k;
      // circle around +y at angular radius `angle`; aOut points away from the centre
      pos[j * 3] = sa * ct; pos[j * 3 + 1] = ca; pos[j * 3 + 2] = sa * st;
      out[j * 3] = ca * ct; out[j * 3 + 1] = -sa; out[j * 3 + 2] = ca * st;
      side[j] = k ? 1 : -1;
      along[j] = i / segments;
    }
  }
  const index = [];
  for (let i = 0; i < segments; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    index.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aOut', new THREE.BufferAttribute(out, 3));
  g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  g.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
  g.setIndex(index);
  return g;
}

const MARK_VERT = /* glsl */ `
uniform float uSize;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uSize;
}`;

// A bright dot inside a dark-edged ring, legible on both the day and night side.
const MARK_FRAG = /* glsl */ `
uniform vec3 uColor;
out vec4 fragColor;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  if (r > 1.0) discard;
  float dot_ = 1.0 - smoothstep(0.26, 0.36, r);
  float ring = smoothstep(0.62, 0.7, r) * (1.0 - smoothstep(0.86, 0.96, r));
  float halo = smoothstep(0.36, 0.5, r) * (1.0 - smoothstep(0.6, 0.66, r)) + (1.0 - smoothstep(0.92, 1.0, r)) * smoothstep(0.86, 0.92, r);
  vec3 col = uColor * max(dot_, ring);
  float a = max(max(dot_, ring), halo * 0.55);
  fragColor = linearToOutputTexel(vec4(col * a, a));
}`;

/** A screen-sized marker at a point on the globe (used for the observer, and for debug markers). */
export function createMarker(color = [1, 0.95, 0.75], sizeCss = 16) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 1.004, 0]), 3));
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: MARK_VERT, fragmentShader: MARK_FRAG,
    uniforms: { uSize: { value: sizeCss }, uColor: { value: new THREE.Color(...color) } },
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return { object: points, sizeCss, material: mat, dispose() { geo.dispose(); mat.dispose(); } };
}

/**
 * Observer marker plus horizon rings for satellites at 550 km (solid) and 1,000 km (fainter, dashed).
 * Everything is built around +y and turned onto the observer with one quaternion.
 */
export function createObserver() {
  const group = new THREE.Group();
  const rings = [
    { altKm: 550, color: [1, 0.95, 0.75], opacity: 0.85, dashes: 0, widthPx: 1.6 },
    { altKm: 1000, color: [1, 0.95, 0.75], opacity: 0.45, dashes: 90, widthPx: 1.3 },
  ].map((r) => {
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: RING_VERT, fragmentShader: RING_FRAG,
      uniforms: {
        uHalfPx: { value: 1 }, uInvFocal: { value: 0.001 }, uColor: { value: new THREE.Color(...r.color) },
        uOpacity: { value: r.opacity }, uDashes: { value: r.dashes },
      },
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(ringGeometry(horizonAngle(r.altKm)), mat);
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { ...r, mesh, mat };
  });
  const marker = createMarker();
  group.add(marker.object);

  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  return {
    group,
    marker,
    /** Turn the group so +y points at this unit vector (Earth-fixed scene axes). */
    place(unitVec) {
      dir.copy(unitVec).normalize();
      group.quaternion.setFromUnitVectors(up, dir);
    },
    /** Keep the rings and marker a constant size on screen. focalPx is in device pixels. */
    setScale(focalPx, dpr) {
      for (const r of rings) {
        r.mat.uniforms.uHalfPx.value = r.widthPx * 0.5 * dpr;
        r.mat.uniforms.uInvFocal.value = 1 / Math.max(focalPx, 1);
      }
      marker.material.uniforms.uSize.value = marker.sizeCss * dpr;
    },
    dispose() {
      rings.forEach((r) => { r.mesh.geometry.dispose(); r.mat.dispose(); });
      marker.dispose();
    },
  };
}
