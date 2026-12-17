// Every satellite in the fleet, propagated on the GPU, judged by the same rule as stars.
//   points   one THREE.Points draw of the whole fleet (eye, all, exposure modes)
//   trails   camera trails: line segments from where each satellite was to where it is,
//            added into an accumulation buffer that fades slowly (exposure mode)
//   census   debug count of what the shader considers above / sunlit / visible, read
//            back from a 1x1 float target, to check the picture against evaluateSky

import * as THREE from 'three';
import { GLSL_ORBIT, MAX_CONSTELLATIONS, MAX_SHELLS } from '../../core/orbits.js';
import { GLSL_BRIGHTNESS } from '../../core/brightness.js';
import { GLSL_VIEW, GLSL_DOT, GLSL_DOT_FRAG, GLSL_SAT, GLSL_ORBIT_PREV } from './glsl.js';

export const MODE = { eye: 0, all: 1, exposure: 2 };

const HEAD = `
${GLSL_ORBIT}
${GLSL_BRIGHTNESS}
${GLSL_VIEW}
${GLSL_DOT}
${GLSL_SAT}
in vec4 aSat;
`;

const pointsVert = /* glsl */ `
${HEAD}
#define MAX_CONSTELLATIONS ${MAX_CONSTELLATIONS}
uniform int uMode;            // 0 eye, 1 all, 2 exposure
uniform float uLimit;         // eye (or camera) limiting magnitude at the zenith
uniform float uDensity;       // 'all' mode: opacity scale for crowded skies
uniform vec3 uConColor[MAX_CONSTELLATIONS];
out vec4 vColor;
out float vSize;

void main() {
  gl_Position = SKY_OFF; gl_PointSize = 0.0; vColor = vec4(0.0); vSize = 0.0;
  if (skyActive(aSat) < 0.5) return;
  vec3 enu; float lit; float mag;
  if (!skySatSeen(skySatEci(aSat), skyStdMag(aSat), enu, lit, mag)) return;
  vec4 clip = skyProject(enu);
  if (clip.w <= 0.0) return;
  vec2 d;
  vec3 col;
  if (uMode == 1) {
    // A shell seen from the ground piles up toward the horizon (more of it per
    // square degree), so dots there are dimmed in step to keep the structure readable.
    float pile = clamp(enu.z + 0.12, 0.0, 1.0);
    if (lit >= 0.5) {
      // sunlit: constellation colour, sized by magnitude, with a floor so faint ones show
      d = skyDot(mag, uLimit);
      d = vec2(max(d.x, 1.5 * uPx), max(d.y, 0.95 * pile * uDensity));
      col = uConColor[skyConstellation(aSat)];
    } else {
      d = vec2(1.5 * uPx, 0.55 * pile * uDensity);   // in Earth's shadow: dark to the eye
      col = vec3(0.5, 0.52, 0.56);
    }
  } else {
    if (mag > uLimit) return;
    d = skyDot(mag, uLimit);
    col = vec3(1.0, 0.95, 0.86);
  }
  vColor = vec4(col, d.y);
  vSize = d.x;
  gl_PointSize = d.x;
  gl_Position = clip;
}
`;

const pointsFrag = /* glsl */ `
${GLSL_DOT_FRAG}
in vec4 vColor;
in float vSize;
out vec4 fragColor;
void main() { fragColor = vec4(vColor.rgb, vColor.a * skyDotMask(vSize)); }
`;

// Trails: instanced line segments, two vertices per satellite (position.x = 0 then, 1 now).
const trailVert = /* glsl */ `
#define SKY_SHELL_TEXTURE
${HEAD}
${GLSL_ORBIT_PREV}
uniform float uLimit;
uniform vec2 uSpin0, uSpin1;  // Earth's turn from each end's instant to now (cos, sin)
uniform float uTrailDt;       // simulated seconds this segment covers
uniform vec2 uRes;            // drawing-buffer pixels
out vec4 vColor;
vec3 spinZ(vec2 cs, vec3 r) { return vec3(cs.x * r.x - cs.y * r.y, cs.y * r.x + cs.x * r.y, r.z); }
void main() {
  gl_Position = SKY_OFF; vColor = vec4(0.0);
  if (skyActive(aSat) < 0.5) return;
  float stdMag = skyStdMag(aSat);
  vec3 e0, e1; float lit0, lit1, m0, m1;
  bool up0 = skySatSeen(spinZ(uSpin0, skySatEciPrev(aSat)), stdMag, e0, lit0, m0);
  bool up1 = skySatSeen(spinZ(uSpin1, skySatEci(aSat)), stdMag, e1, lit1, m1);
  if (!up0 || !up1) return;
  vec4 c0 = skyProject(e0), c1 = skyProject(e1);
  if (c0.w <= 0.0 || c1.w <= 0.0) return;
  if (min(m0, m1) > uLimit) return;
  // A trail's light is spread along its length: a pixel collects light only while
  // the satellite crosses it. Fast movers leave fainter trails than slow ones.
  float lenPx = length((c1.xy / c1.w - c0.xy / c0.w) * uRes * 0.5) / uPx;
  float dwell = clamp(12.0 * uTrailDt / max(lenPx, 1.0), 0.08, 1.0);
  bool now = position.x > 0.5;
  float mag = now ? m1 : m0;
  vColor = vec4(1.0, 0.95, 0.86, mag > uLimit ? 0.0 : skyDot(mag, uLimit).y * dwell);
  gl_Position = now ? c1 : c0;
}
`;

const trailFrag = /* glsl */ `
in vec4 vColor;
out vec4 fragColor;
void main() { fragColor = vColor; }
`;

// Census: every active satellite writes (above, sunlit, visible) into one float pixel.
const censusVert = /* glsl */ `
${HEAD}
uniform float uLimit;
out vec3 vCount;
void main() {
  gl_Position = SKY_OFF; gl_PointSize = 0.0; vCount = vec3(0.0);
  if (skyActive(aSat) < 0.5) return;
  vec3 enu; float lit; float mag;
  if (!skySatSeen(skySatEci(aSat), skyStdMag(aSat), enu, lit, mag)) return;
  vCount = vec3(1.0, lit >= 0.5 ? 1.0 : 0.0, mag <= uLimit ? 1.0 : 0.0);
  gl_PointSize = 1.0;
  gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
}
`;
const censusFrag = /* glsl */ `
in vec3 vCount;
out vec4 fragColor;
void main() { fragColor = vec4(vCount, 1.0); }
`;

const fsVert = /* glsl */ `
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;
const fadeFrag = /* glsl */ `
uniform sampler2D tPrev;
uniform float uFade;
uniform float uFloor;  // 8-bit targets: subtract a little so trails do fade to black
in vec2 vUv;
out vec4 fragColor;
void main() { fragColor = vec4(max(texture(tPrev, vUv).rgb * uFade - uFloor, 0.0), 1.0); }
`;
const compositeFrag = /* glsl */ `
uniform sampler2D tAccum;
in vec2 vUv;
out vec4 fragColor;
void main() { fragColor = vec4(min(texture(tAccum, vUv).rgb, 1.0), 1.0); }
`;

function fullScreen(mat, order) {
  const geo = new THREE.BufferGeometry();
  geo.setDrawRange(0, 3);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
}

export function createSatellites(uniforms, fleet) {
  const satAttr = new THREE.BufferAttribute(fleet.attrs, 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('aSat', satAttr);
  geo.setDrawRange(0, fleet.count);

  const conColor = new Float32Array(MAX_CONSTELLATIONS * 3);
  fleet.constellations.forEach((c, i) => conColor.set(c.color ?? [1, 1, 1], i * 3));

  const pointsMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: pointsVert,
    fragmentShader: pointsFrag,
    uniforms: {
      ...uniforms,
      uMode: { value: 0 },
      uLimit: { value: 6 },
      uDensity: { value: 1 },
      uConColor: { value: conColor },
    },
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, pointsMat);
  points.frustumCulled = false;
  points.renderOrder = 3;

  // Trails and census are built on first use; they cost a second copy of the fleet on the GPU.
  let trail = null, census = null;

  function makeTrail() {
    const tgeo = new THREE.InstancedBufferGeometry();
    tgeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
    tgeo.setAttribute('aSat', new THREE.InstancedBufferAttribute(fleet.attrs, 4));
    tgeo.instanceCount = fleet.count;
    const shellData = new Float32Array(MAX_SHELLS * 4 * 3);
    const shellTex = new THREE.DataTexture(shellData, MAX_SHELLS, 3, THREE.RGBAFormat, THREE.FloatType);
    shellTex.minFilter = shellTex.magFilter = THREE.NearestFilter;
    shellTex.generateMipmaps = false;
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: trailVert,
      fragmentShader: trailFrag,
      uniforms: { ...uniforms, uShells: { value: shellTex }, uLimit: pointsMat.uniforms.uLimit },
      transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const lines = new THREE.LineSegments(tgeo, mat);
    lines.frustumCulled = false;
    const fadeMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: fsVert, fragmentShader: fadeFrag,
      uniforms: { tPrev: { value: null }, uFade: { value: 1 }, uFloor: { value: 0 } },
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    });
    const compMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: fsVert, fragmentShader: compositeFrag,
      uniforms: { tAccum: { value: null } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const lineScene = new THREE.Scene();
    lineScene.add(lines);
    const fadeScene = new THREE.Scene();
    fadeScene.add(fullScreen(fadeMat, 0));
    const composite = fullScreen(compMat, 2);
    trail = { tgeo, mat, lines, lineScene, fadeMat, fadeScene, compMat, composite, shellData, shellTex, rts: null, half: false };
    return trail;
  }

  function makeCensus(renderer) {
    const ext = renderer.extensions;
    const float = ext.has('EXT_color_buffer_float') && ext.has('EXT_float_blend');
    const rt = new THREE.WebGLRenderTarget(1, 1, {
      type: float ? THREE.FloatType : THREE.HalfFloatType,
      depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: censusVert, fragmentShader: censusFrag,
      uniforms: { ...uniforms, uLimit: { value: 6 } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(pts);
    census = { rt, mat, scene, buf: float ? new Float32Array(4) : new Uint16Array(4), exact: float };
    return census;
  }

  return {
    points,
    uniforms: pointsMat.uniforms,
    get trail() { return trail; },
    ensureTrail: () => trail ?? makeTrail(),
    /** Exact GPU counts of what the satellite shader sees (debug). */
    census(renderer, camera, eyeLimit) {
      const c = census ?? makeCensus(renderer);
      c.mat.uniforms.uLimit.value = eyeLimit;
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(c.rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(c.scene, camera);
      renderer.readRenderTargetPixels(c.rt, 0, 0, 1, 1, c.buf);
      renderer.setRenderTarget(prev);
      const v = (i) => Math.round(c.exact ? c.buf[i] : THREE.DataUtils.fromHalfFloat(c.buf[i]));
      return { above: v(0), aboveSunlit: v(1), visible: v(2), exact: c.exact };
    },
    dispose() {
      geo.dispose(); pointsMat.dispose();
      if (trail) {
        trail.tgeo.dispose(); trail.mat.dispose(); trail.shellTex.dispose(); trail.fadeMat.dispose(); trail.compMat.dispose();
        trail.composite.geometry.dispose(); trail.fadeScene.children[0].geometry.dispose();
        trail.rts?.forEach((r) => r.dispose());
      }
      if (census) { census.rt.dispose(); census.mat.dispose(); }
    },
  };
}
