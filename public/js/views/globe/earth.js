// The Earth: NASA Blue Marble by day, Black Marble city lights by night, blended
// across the real terminator, with a thin atmosphere.
import * as THREE from 'three';

const TEX = {
  hi: { day: '../../../assets/earth/day-4096.jpg', night: '../../../assets/earth/night-4096.jpg' },
  lo: { day: '../../../assets/earth/day-2048.jpg', night: '../../../assets/earth/night-2048.jpg' },
};

const EARTH_VERT = /* glsl */ `
out vec2 vUv;
out vec3 vN;
out vec3 vWorld;
void main() {
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Lighting is done in linear light. The day side is plain Lambert, so the
// 50 % point of the shading is exactly where the Sun is on the horizon.
const EARTH_FRAG = /* glsl */ `
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform float uHasTex;
uniform vec3 uSun;        // unit vector to the Sun, scene axes
in vec2 vUv;
in vec3 vN;
in vec3 vWorld;
out vec4 fragColor;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vWorld);
  float mu = dot(N, uSun);                       // sine of the Sun's altitude here
  vec3 albedo = mix(vec3(0.02, 0.05, 0.12), texture(uDay, vUv).rgb, uHasTex);
  vec3 lights = texture(uNight, vUv).rgb * uHasTex;

  // Day: Lambert, dimmed and reddened by the air the sunlight crosses when the
  // Sun is low (relative to an overhead Sun), so the terminator fades as it does from orbit.
  float lambert = max(mu, 0.0);
  float airmass = 1.0 / (lambert + 0.03);
  vec3 trans = exp(-vec3(0.05, 0.09, 0.18) * (airmass - 1.0));
  vec3 col = albedo * trans * (1.15 * pow(lambert, 0.85));

  // Sun glint on water (dark, strongly blue pixels in the day map).
  float ocean = smoothstep(1.4, 4.0, albedo.b / (albedo.r + 0.003)) * (1.0 - smoothstep(0.02, 0.08, albedo.r + albedo.g));
  vec3 H = normalize(uSun + V);
  col += ocean * trans * vec3(1.0, 0.92, 0.8) * 0.12 * pow(max(dot(N, H), 0.0), 260.0) * step(0.0, mu);

  // Twilight: skylight still reaches the ground for a few degrees past the terminator.
  col += albedo * vec3(0.016, 0.014, 0.018) * exp(min(mu, 0.0) * 28.0) * (1.0 - smoothstep(0.0, 0.15, mu));

  // Night: city lights fade in once the Sun is a few degrees down.
  float night = 1.0 - smoothstep(-0.10, 0.0, mu);
  col += night * (lights * lights * 1.6 + albedo * 0.012);

  // Atmosphere seen edge-on: blue on the day side, faint at night.
  float rim = pow(1.0 - max(dot(N, V), 0.0), 5.0);
  float litRim = smoothstep(-0.2, 0.3, mu);
  col += rim * mix(vec3(0.002, 0.004, 0.01), vec3(0.10, 0.22, 0.60), litRim);

  fragColor = linearToOutputTexel(vec4(col, 1.0));
}`;

const HALO_VERT = /* glsl */ `
out vec3 vN;
out vec3 vWorld;
void main() {
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// A thin shell drawn from the inside: bright just outside the limb, fading out.
const HALO_R = 1.028;
const HALO_FRAG = /* glsl */ `
#define EDGE_AT_LIMB ${Math.sqrt(1 - 1 / (HALO_R * HALO_R)).toFixed(5)}
uniform vec3 uSun;
in vec3 vN;
in vec3 vWorld;
out vec4 fragColor;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vWorld);
  // 0 at the shell's own silhouette, EDGE_AT_LIMB where the sight line grazes the Earth
  // (sqrt(1 - 1/R^2) for a shell of radius R, whatever the camera distance).
  float edge = clamp(-dot(N, V), 0.0, 1.0) / EDGE_AT_LIMB;
  float glow = exp(-5.0 * (1.0 - min(edge, 1.0))) * smoothstep(0.0, 0.15, edge);
  float lit = smoothstep(-0.35, 0.3, dot(N, uSun));
  vec3 col = glow * mix(vec3(0.01, 0.02, 0.05), vec3(0.25, 0.5, 1.0), lit) * 0.9;
  fragColor = linearToOutputTexel(vec4(col, 1.0));
}`;

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {{ small: boolean, onError?: Function, onReady?: Function }} opts  small = load the 2048 px tier
 */
export function createEarth(renderer, { small, onError, onReady }) {
  const group = new THREE.Group();
  const sun = { value: new THREE.Vector3(1, 0, 0) };
  const geo = new THREE.SphereGeometry(1, 160, 80);

  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const uniforms = { uDay: { value: blank }, uNight: { value: blank }, uHasTex: { value: 0 }, uSun: sun };
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: EARTH_VERT, fragmentShader: EARTH_FRAG, uniforms,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 0;
  group.add(mesh);

  const haloMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: HALO_VERT, fragmentShader: HALO_FRAG,
    uniforms: { uSun: sun }, side: THREE.BackSide, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(HALO_R, 96, 48), haloMat);
  halo.renderOrder = 1;
  group.add(halo);

  // Depth-only copy for the satellite pass, so the Earth hides satellites behind it.
  const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  const depthMesh = new THREE.Mesh(geo, depthMat);
  depthMesh.renderOrder = -1;

  const tier = small ? TEX.lo : TEX.hi;
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures = [];
  let loaded = 0;
  let disposed = false;
  const failed = new Map();
  function load(url, slot) {
    failed.delete(slot);
    loader.load(new URL(url, import.meta.url).href, (t) => {
      if (disposed) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      textures.push(t);
      uniforms[slot].value = t;
      if (++loaded === 2) {
        uniforms.uHasTex.value = 1;
        onReady?.();
      }
    }, undefined, () => {
      if (disposed) return;
      failed.set(slot, url);
      console.warn(`globe: could not load ${url}`);
      onError?.();
    });
  }
  load(tier.day, 'uDay');
  load(tier.night, 'uNight');

  return {
    group,
    depthMesh,
    sun: sun.value,
    retry() { for (const [slot, url] of failed) load(url, slot); },
    dispose() {
      disposed = true;
      geo.dispose(); halo.geometry.dispose();
      mat.dispose(); haloMat.dispose(); depthMat.dispose();
      blank.dispose();
      textures.forEach((t) => t.dispose());
    },
  };
}
