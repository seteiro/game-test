// Procedural roasted-potato mesh, dual-layer skin/flesh shader, peel mask,
// and exact CPU raycasting for Peel the Potato.
//
// Coordinate contract:
//   u = longitude / 2π (0 at +X, increasing toward +Z)
//   v = latitude / π  (0 at +Y pole, 1 at -Y pole)
// The peel mask is a 256 x 192 R8 equirectangular texture in that same UV space.

import {
  VARIETIES,
  POTATO_CENTER,
  TABLE_Y,
} from './contract.js';
import {
  m4,
  v3,
  clamp,
  lerp,
  smoothstep,
  mulberry32,
  noise3D,
  fbm3D,
  compileProgram,
} from './math3d.js';

export const POTATO_MASK_WIDTH = 256;
export const POTATO_MASK_HEIGHT = 192;
export const POTATO_LON_SEGMENTS = 64;
export const POTATO_LAT_SEGMENTS = 48;

const MASK_W = POTATO_MASK_WIDTH;
const MASK_H = POTATO_MASK_HEIGHT;
const LON = POTATO_LON_SEGMENTS;
const LAT = POTATO_LAT_SEGMENTS;
const GRID_W = LON + 1;
const VERTEX_COUNT = GRID_W * (LAT + 1);
const EPSILON = 1e-8;

const MASK_WEIGHTS = new Float32Array(MASK_W * MASK_H);
let MASK_WEIGHT_TOTAL = 0;
for (let y = 0; y < MASK_H; y++) {
  const theta = ((y + 0.5) / MASK_H) * Math.PI;
  const w = Math.max(0, Math.sin(theta));
  for (let x = 0; x < MASK_W; x++) {
    MASK_WEIGHTS[y * MASK_W + x] = w;
    MASK_WEIGHT_TOTAL += w;
  }
}

const VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec2 aEyeData;

uniform mat4 uViewProj;
uniform mat4 uModel;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out vec2 vUV;
out vec2 vEyeData;

void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorldPos = world.xyz;
  vLocalPos = aPosition;
  vNormal = normalize(mat3(uModel) * aNormal);
  vUV = aUV;
  vEyeData = aEyeData;
  gl_Position = uViewProj * world;
}
`;

const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec2 vUV;
in vec2 vEyeData;

uniform mat4 uModel;
uniform sampler2D uPeelMask;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSkinDark;
uniform vec3 uSkinLight;
uniform vec3 uSkinInner;
uniform vec3 uFleshBase;
uniform vec3 uFleshWarm;
uniform float uFleshGolden;
uniform float uVariety;
uniform float uCharAmount;
uniform float uSeed;
uniform float uTime;

out vec4 fragColor;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float valueNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  // C2 quintic interpolation keeps both the colour fields and their object-
  // space finite differences smooth across every integer noise-grid seam.
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

float fbm3(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * valueNoise(p);
    p = p * 2.03 + vec3(17.13, 9.27, 23.71);
    amp *= 0.5;
  }
  return sum;
}

float fbm2(vec3 p) {
  return valueNoise(p) * 0.62 + valueNoise(p * 2.03 + vec3(17.13, 9.27, 23.71)) * 0.38;
}

float ridgedNoise(vec3 p) {
  return 1.0 - abs(2.0 * valueNoise(p) - 1.0);
}

// Object-space, strongly anisotropic fBM: features flow along the potato's
// X axis instead of turning into screen-space ticks or vertical UV stripes.
float stretchedRidgedFbm(vec3 p) {
  vec3 q = p * vec3(2.4, 9.5, 9.5);
  q.x += (valueNoise(p * vec3(2.4, 3.0, 3.0) + vec3(19.0, uSeed * 0.015, 2.0)) - 0.5) * 1.45;
  q.y += (valueNoise(p * vec3(1.7, 3.2, 3.2) + vec3(3.1, uSeed * 0.013, 8.0)) - 0.5) * 1.15;
  q.z += (valueNoise(p * vec3(1.9, 3.6, 3.6) + vec3(11.0, 2.0, uSeed * 0.017)) - 0.5) * 1.15;
  float sum = 0.0;
  float norm = 0.0;
  float amp = 0.55;
  for (int i = 0; i < 3; i++) {
    sum += amp * ridgedNoise(q);
    norm += amp;
    q = q * 2.06 + vec3(7.1, 13.7, 3.9);
    amp *= 0.5;
  }
  return sum / norm;
}

// F1 is distance to a crumb cell centre; F2-F1 opens dark pores between cells.
vec2 cellularCrumb(vec3 p) {
  // Eight neighbouring cells are sufficient for a starch crumb and keep the
  // fragment cost bounded on integrated GPUs.
  vec3 ip = floor(p - 0.5);
  vec3 fp = fract(p - 0.5);
  float f1 = 8.0;
  float f2 = 8.0;
  for (int z = 0; z <= 1; z++) {
    for (int y = 0; y <= 1; y++) {
      for (int x = 0; x <= 1; x++) {
        vec3 g = vec3(float(x), float(y), float(z));
        vec3 cell = ip + g;
        vec3 offset = vec3(
          hash31(cell + vec3(0.0, 0.0, 0.0)),
          hash31(cell + vec3(19.1, 7.3, 3.7)),
          hash31(cell + vec3(5.9, 31.7, 13.1))
        );
        vec3 r = g + offset - fp;
        float d = dot(r, r);
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
  }
  return vec2(sqrt(f1), sqrt(f2) - sqrt(f1));
}

// Bump heights are deliberately smooth, low-cost object-space fields. Their
// central differences never use screen-space derivatives, so a 2x2 pixel quad
// cannot turn a crumb or wrinkle into a hard hash-brown pixel block.
float skinBumpHeight(vec3 p) {
  float broad = fbm2(p * 2.35 + vec3(1.7, uSeed * 0.011, 8.3));
  float wrinkle = ridgedNoise(p * vec3(2.4, 9.5, 9.5) + vec3(uSeed * 0.006, 2.7, 5.1));
  float fine = valueNoise(p * vec3(4.8, 22.0, 22.0) + vec3(4.3, uSeed * 0.009, 2.8));
  return (broad - 0.5) * 0.0038 + (wrinkle - 0.5) * 0.0056 + (fine - 0.5) * 0.00065;
}

float fleshBumpHeight(vec3 p) {
  float crumb = fbm2(p * 31.0 + vec3(uSeed * 0.015, 14.0, 3.0));
  float fiber = valueNoise(p * vec3(6.5, 19.0, 19.0) + vec3(2.0, 19.0, 5.0));
  float moisture = valueNoise(p * 52.0 + vec3(7.0, uSeed * 0.019, 21.0));
  return (crumb - 0.5) * 0.0026 + (fiber - 0.5) * 0.00065 + moisture * 0.00035;
}

vec3 objectHeightGradient(vec3 p, bool flesh) {
  const float eps = 0.012;
  vec3 dx = vec3(eps, 0.0, 0.0);
  vec3 dy = vec3(0.0, eps, 0.0);
  vec3 dz = vec3(0.0, 0.0, eps);
  float hx0 = flesh ? fleshBumpHeight(p - dx) : skinBumpHeight(p - dx);
  float hx1 = flesh ? fleshBumpHeight(p + dx) : skinBumpHeight(p + dx);
  float hy0 = flesh ? fleshBumpHeight(p - dy) : skinBumpHeight(p - dy);
  float hy1 = flesh ? fleshBumpHeight(p + dy) : skinBumpHeight(p + dy);
  float hz0 = flesh ? fleshBumpHeight(p - dz) : skinBumpHeight(p - dz);
  float hz1 = flesh ? fleshBumpHeight(p + dz) : skinBumpHeight(p + dz);
  return vec3(hx1 - hx0, hy1 - hy0, hz1 - hz0) / (2.0 * eps);
}

vec3 perturbObjectNormal(vec3 localPos, vec3 worldNormal, bool flesh, float strength) {
  mat3 model3 = mat3(uModel);
  vec3 localNormal = normalize(transpose(model3) * worldNormal);
  vec3 gradient = objectHeightGradient(localPos, flesh);
  vec3 bumped = normalize(localNormal - gradient * strength);
  return normalize(model3 * bumped);
}

float maskAt(vec2 uv) {
  return texture(uPeelMask, vec2(fract(uv.x), clamp(uv.y, 0.001, 0.999))).r;
}

vec3 acesFilmic(vec3 x) {
  // Narkowicz ACES filmic fit: keeps golden flesh below white while retaining
  // warm highlight roll-off and deep caramel shadows.
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 shadeSkin(vec3 base, vec3 n, vec3 lightDir, vec3 viewDir) {
  float ndl = max(dot(n, lightDir), 0.0);
  float ndv = max(dot(n, viewDir), 0.0);
  vec3 halfDir = normalize(lightDir + viewDir);
  float spec = pow(max(dot(n, halfDir), 0.0), 24.0) * 0.026;
  float rim = pow(1.0 - ndv, 3.0) * 0.075;
  vec3 hemi = mix(vec3(0.20, 0.135, 0.085), vec3(0.56, 0.47, 0.35), n.y * 0.5 + 0.5);
  vec3 warmSun = vec3(1.0, 0.86, 0.66);
  vec3 color = base * (hemi * 0.52 + warmSun * ndl * 0.90);
  color += warmSun * spec;
  color += vec3(1.0, 0.46, 0.16) * rim * (0.25 + 0.75 * ndl);
  return color;
}

vec3 shadeFlesh(vec3 base, vec3 n, vec3 lightDir, vec3 viewDir, float edge, float grain) {
  float ndl = dot(n, lightDir);
  float ndv = max(dot(n, viewDir), 0.0);
  // Warm wrap diffuse keeps baked starch luminous even when the sun grazes it.
  float wrapped = max(ndl * 0.55 + 0.45, 0.0);
  vec3 halfDir = normalize(lightDir + viewDir);
  float moist = pow(max(dot(n, halfDir), 0.0), 46.0) * 0.055;
  float sparkle = smoothstep(0.93, 0.998, grain) * pow(max(dot(n, halfDir), 0.0), 26.0) * 0.045;
  float backGlow = pow(max(-ndl, 0.0), 1.35);
  float terminator = exp(-pow((ndl - 0.02) / 0.32, 2.0));
  float edgeGlow = pow(1.0 - ndv, 2.2) * edge;
  vec3 hemi = mix(vec3(0.46, 0.32, 0.15), vec3(0.78, 0.64, 0.38), n.y * 0.5 + 0.5);
  vec3 warmSun = vec3(1.0, 0.88, 0.62);
  vec3 color = base * (hemi * 0.52 + warmSun * wrapped * 0.78);
  float warmth = mix(0.38, 1.0, clamp(uFleshGolden, 0.0, 1.0));
  // Orange-gold starch bounce reads as hot, moist subsurface scatter rather
  // than the muddy brown ambient occlusion seen in V2.
  color += base * vec3(1.0, 0.38, 0.045) * (backGlow * 0.24 + terminator * 0.045) * warmth;
  color += vec3(1.0, 0.74, 0.32) * (moist + sparkle);
  color += vec3(1.0, 0.43, 0.06) * edgeGlow * 0.10 * warmth;
  return color;
}

void main() {
  vec3 nGeom = normalize(vNormal);
  vec3 viewDir = normalize(uCamPos - vWorldPos);
  vec3 lightDir = normalize(uSunDir);
  vec2 uv = vUV;

  // The 256 x 192 mask supplies the torn silhouette. A small 3D ridged
  // perturbation makes the otherwise bitmapped border tear like paper, while
  // the tight threshold prevents the old wide, painted-on transition band.
  float mask = maskAt(uv);
  float tearJag = (ridgedNoise(vLocalPos * 59.0 + vec3(4.7, uSeed * 0.023, 13.1)) - 0.5) * 0.16;
  float tearFine = (valueNoise(vLocalPos * 113.0 + vec3(17.0, 3.0, uSeed * 0.019)) - 0.5) * 0.028;
  float tearField = mask + tearJag + tearFine;
  float peeled = smoothstep(0.47, 0.53, tearField);
  float peelDistance = tearField - 0.5;

  float skinSide = smoothstep(0.0, 0.004, -peelDistance);
  float lip = skinSide * (1.0 - smoothstep(0.006, 0.018, -peelDistance));
  float fleshSide = smoothstep(0.0, 0.004, peelDistance);
  float fleshEdge = fleshSide * (1.0 - smoothstep(0.008, 0.038, peelDistance));

  // A one-to-two texel lookup toward the sun gives the thick skin a narrow,
  // directional cast shadow instead of a muddy ambient halo.
  vec3 localLight = normalize(vec3(
    dot(lightDir, uModel[0].xyz),
    dot(lightDir, uModel[1].xyz),
    dot(lightDir, uModel[2].xyz)
  ));
  vec2 lightUV = normalize(vec2(localLight.z, -localLight.y) + vec2(0.001)) * vec2(1.4 / 256.0, 1.2 / 192.0);
  float lightOccluder = 1.0 - maskAt(uv + lightUV);
  float thicknessShadow = fleshEdge * (0.26 + 0.38 * max(dot(nGeom, lightDir), 0.0) + 0.42 * lightOccluder);

  vec3 lipColor = mix(uSkinInner, vec3(1.0, 0.90, 0.70), 0.55);
  float lipLight = 0.55 + 0.75 * max(dot(nGeom, lightDir), 0.0)
    + 0.35 * pow(1.0 - max(dot(nGeom, viewDir), 0.0), 2.0);
  lipColor *= lipLight;

  vec3 skin = uSkinDark;
  vec3 skinN = nGeom;

  // Every wrinkle and roast field is continuous 3D object-space noise. There
  // is no UV hash or integer-grid lookup to stamp vertical dashes on the skin.
  if (peeled < 0.999) {
    vec3 p = vLocalPos;
    float broad = fbm3(p * 3.15 + vec3(uSeed * 0.011, 1.7, 8.3));
    float wrinkle = stretchedRidgedFbm(p + vec3(uSeed * 0.006, 2.7, 5.1));
    float wrinklePatchNoise = broad * 0.82 + valueNoise(p * vec3(1.25, 3.4, 3.4) + vec3(6.0, 1.0, uSeed * 0.012)) * 0.18;
    float wrinklePatch = smoothstep(0.25, 0.72, wrinklePatchNoise);
    float wrinkleRidge = smoothstep(0.50, 0.84, wrinkle) * mix(0.55, 1.0, wrinklePatch);
    float wrinkleValley = 1.0 - smoothstep(0.18, 0.46, wrinkle);
    float crease = wrinkleValley * mix(0.50, 1.0, wrinklePatch);
    float blister = smoothstep(0.62, 0.84, fbm2(p * 5.2 + vec3(8.1, 2.2, uSeed * 0.013)));
    float micro = valueNoise(p * 18.0 + vec3(uSeed * 0.021, 5.5, 12.1));
    float charField = fbm3(p * 3.6 + vec3(19.0, 4.4, 1.8));
    float roastPatch = smoothstep(0.50, 0.70, charField);
    float charThreshold = mix(0.86, 0.60, clamp(uCharAmount, 0.0, 1.0));
    float charred = smoothstep(charThreshold, charThreshold + 0.14, charField);
    float lenticel = smoothstep(0.86, 0.98, valueNoise(p * 14.0 + vec3(2.0, 13.0, uSeed * 0.027)));
    float eyeCavity = smoothstep(0.12, 0.85, vEyeData.x);
    float eyeRim = smoothstep(0.08, 0.90, vEyeData.y);

    float toasted = clamp(0.08 + broad * 0.66 + wrinkleRidge * 0.16 + micro * 0.04, 0.0, 1.0);
    skin = mix(uSkinDark, uSkinLight, toasted);
    skin *= vec3(0.96, 0.84, 0.74);
    skin *= 1.0 - crease * 0.18;
    skin += uSkinInner * wrinkleRidge * 0.035;
    skin += vec3(0.08, 0.035, 0.008) * blister;
    skin *= mix(vec3(1.0), vec3(1.16, 0.82, 0.62), roastPatch * 0.55);
    skin = mix(skin, skin * 0.24 + vec3(0.008, 0.002, 0.001), charred * 0.88);
    skin = mix(skin, vec3(0.08, 0.035, 0.010), lenticel * 0.42);
    skin *= 1.0 - eyeCavity * 0.80;
    skin *= 1.0 - eyeRim * (1.0 - eyeCavity) * 0.30;
    skin += uSkinInner * eyeRim * 0.075;
    skin += uSkinInner * smoothstep(0.80, 0.98, micro) * 0.010;

    // Silky longitudinal baked wrinkles, without any screen-space bump.
    skinN = perturbObjectNormal(p, nGeom, false, 0.58);
    skin = mix(skin, lipColor, lip * 0.94);
  }

  vec3 flesh = uFleshBase;
  vec3 fleshN = nGeom;
  float grain = 0.5;

  if (peeled > 0.001) {
    vec3 p = vLocalPos;
    float crumb = fbm3(p * 27.0 + vec3(uSeed * 0.015, 14.0, 3.0));
    vec2 cells = cellularCrumb(p * 48.0 + vec3(7.0, uSeed * 0.012, 21.0));
    float granule = 1.0 - smoothstep(0.06, 0.62, cells.x);
    float pore = smoothstep(0.018, 0.14, cells.y);
    grain = valueNoise(p * 137.0 + vec3(7.0, uSeed * 0.019, 21.0));
    float fiber = 1.0 - abs(2.0 * fbm2(p * vec3(8.0, 20.0, 20.0) + vec3(2.0, 19.0, 5.0)) - 1.0);

    float golden = 1.0 - step(0.5, uVariety);
    float purple = step(1.5, uVariety) * (1.0 - step(2.5, uVariety));
    float charcoal = step(2.5, uVariety);

    // Display targets after the ACES fit are golden #ffd856 / #fff1aa /
    // #d88e22, red #faf2d8, purple #b074de, and charcoal #ffc928. The
    // pre-tonemap radiance is intentionally above one to keep the starch
    // luminous without flattening it to a flat yellow decal.
    vec3 fleshDeep = mix(vec3(4.0, 1.90, 1.70), vec3(2.80, 0.90, 0.25), golden);
    fleshDeep = mix(fleshDeep, vec3(0.45, 0.26, 1.60), purple);
    fleshDeep = mix(fleshDeep, vec3(3.60, 0.80, 0.15), charcoal);
    vec3 fleshLight = mix(vec3(5.80, 2.60, 2.40), vec3(5.00, 1.55, 0.44), golden);
    fleshLight = mix(fleshLight, vec3(0.72, 0.40, 2.40), purple);
    fleshLight = mix(fleshLight, vec3(5.50, 1.30, 0.23), charcoal);
    vec3 fleshHighlight = mix(vec3(6.50, 3.30, 3.00), vec3(6.00, 2.60, 0.58), golden);
    fleshHighlight = mix(fleshHighlight, vec3(1.00, 0.70, 3.00), purple);
    fleshHighlight = mix(fleshHighlight, vec3(6.20, 1.80, 0.35), charcoal);

    float crumbMix = clamp(0.42 + crumb * 0.38 + granule * 0.12, 0.0, 1.0);
    flesh = mix(fleshDeep, fleshLight, crumbMix);
    flesh = mix(flesh, fleshHighlight, smoothstep(0.80, 0.98, grain) * 0.16);
    flesh *= 0.94 + granule * 0.10 - pore * 0.055 + (grain - 0.5) * 0.03;
    flesh *= 0.98 + fiber * 0.04;
    flesh += fleshHighlight * smoothstep(0.90, 0.998, grain) * 0.012;
    float heatShimmer = 0.5 + 0.5 * sin(uTime * 1.65 + crumb * 9.0 + p.x * 4.2);
    flesh += fleshHighlight * heatShimmer * 0.003;

    // Gentle C2 object-space crumb bump: soft, fluffy, and faintly moist,
    // never crunchy fried sand or a 2x2 derivative-noise mosaic.
    fleshN = perturbObjectNormal(p, nGeom, true, 0.22);
    vec3 recessedFleshN = normalize(mix(fleshN, normalize(fleshN - nGeom * 0.90), fleshEdge * 0.68));
    fleshN = recessedFleshN;

    // The papery lip casts a narrow, warm-brown contact shadow onto the
    // luminous flesh while leaving the 256 x 192 torn silhouette untouched.
    flesh *= 1.0 - thicknessShadow * 0.58;
    flesh = mix(flesh, vec3(0.34, 0.095, 0.008), thicknessShadow * 0.30);
  }

  vec3 n = normalize(mix(skinN, fleshN, peeled));
  vec3 color = mix(
    shadeSkin(skin, n, lightDir, viewDir),
    shadeFlesh(flesh, n, lightDir, viewDir, fleshEdge, grain),
    peeled
  );
  color += lipColor * lip * 0.045;
  float rimTransmission = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
  color += uFleshWarm * rimTransmission * fleshEdge * 0.06;

  float exposure = mix(1.10, 1.04, peeled);
  color = acesFilmic(max(color, vec3(0.0)) * exposure);
  color += (hash31(vec3(gl_FragCoord.xy, uSeed)) - 0.5) / 255.0;
  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

function finiteNumber(x) {
  return typeof x === 'number' && Number.isFinite(x);
}

function wrapU(u) {
  if (!finiteNumber(u)) return 0;
  return ((u % 1) + 1) % 1;
}

function clampV(v) {
  if (!finiteNumber(v)) return 0;
  return clamp(v, 0, 1);
}

function cssColor(rgb, alpha = 1) {
  const r = Math.round(clamp(rgb[0], 0, 1) * 255);
  const g = Math.round(clamp(rgb[1], 0, 1) * 255);
  const b = Math.round(clamp(rgb[2], 0, 1) * 255);
  return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function normalizeOrFallback(v, fallback = [0, 1, 0]) {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (!(len > 1e-10) || !Number.isFinite(len)) return fallback.slice();
  return [v[0] / len, v[1] / len, v[2] / len];
}

function createMaskTexture(gl) {
  const texture = gl.createTexture();
  const previousActive = gl.getParameter(gl.ACTIVE_TEXTURE);
  const previousBinding = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const previousAlignment = gl.getParameter(gl.UNPACK_ALIGNMENT);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.R8,
    MASK_W,
    MASK_H,
    0,
    gl.RED,
    gl.UNSIGNED_BYTE,
    null,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  gl.bindTexture(gl.TEXTURE_2D, previousBinding);
  gl.activeTexture(previousActive);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, previousAlignment);
  return texture;
}

function uploadPeelMask(model, gl) {
  const context = gl || model.gl;
  if (!context || !model.peelMask) return false;
  const previousActive = context.getParameter(context.ACTIVE_TEXTURE);
  const previousBinding = context.getParameter(context.TEXTURE_BINDING_2D);
  const previousAlignment = context.getParameter(context.UNPACK_ALIGNMENT);

  context.activeTexture(context.TEXTURE0);
  context.bindTexture(context.TEXTURE_2D, model.peelTexture);
  context.pixelStorei(context.UNPACK_ALIGNMENT, 1);
  context.texSubImage2D(
    context.TEXTURE_2D,
    0,
    0,
    0,
    MASK_W,
    MASK_H,
    context.RED,
    context.UNSIGNED_BYTE,
    model.peelMask,
  );

  context.bindTexture(context.TEXTURE_2D, previousBinding);
  context.activeTexture(previousActive);
  context.pixelStorei(context.UNPACK_ALIGNMENT, previousAlignment);
  return true;
}

export function createPotatoModel(gl) {
  if (!gl) throw new Error('createPotatoModel requires a WebGL2 context');

  const model = {
    gl,
    vao: gl.createVertexArray(),
    positionBuffer: gl.createBuffer(),
    normalBuffer: gl.createBuffer(),
    uvBuffer: gl.createBuffer(),
    eyeBuffer: gl.createBuffer(),
    indexBuffer: gl.createBuffer(),
    peelTexture: createMaskTexture(gl),
    program: compileProgram(gl, VERTEX_SHADER_SOURCE, FRAGMENT_SHADER_SOURCE, 'potato'),
    uniforms: {},
    maskWidth: MASK_W,
    maskHeight: MASK_H,
    peelMaskWidth: MASK_W,
    peelMaskHeight: MASK_H,
    lonSegments: LON,
    latSegments: LAT,
    vertexCount: VERTEX_COUNT,
    indexCount: LON * LAT * 6,
    positions: null,
    normals: null,
    uvs: null,
    eyeData: null,
    maskSurfacePositions: null,
    indices: null,
    peelMask: new Uint8Array(MASK_W * MASK_H),
    maskWeights: MASK_WEIGHTS,
    maskWeightTotal: MASK_WEIGHT_TOTAL,
    peeledPercent: 0,
    varietyIdx: 0,
    seed: 0,
    crackSeed: 0,
    crackCenterLocal: [0, 0, 0],
    bounds: null,
    shadowInfo: { rx: 1, rz: 1 },
    boundingSphere: { center: [0, 0, 0], radius: 1 },
    eyes: [],
    rootNubs: [],
  };

  const uniformNames = [
    'uViewProj',
    'uModel',
    'uCamPos',
    'uSunDir',
    'uSkinDark',
    'uSkinLight',
    'uSkinInner',
    'uFleshBase',
    'uFleshWarm',
    'uFleshGolden',
    'uVariety',
    'uCharAmount',
    'uSeed',
    'uTime',
    'uPeelMask',
  ];
  for (const name of uniformNames) {
    model.uniforms[name] = gl.getUniformLocation(model.program, name);
  }

  gl.bindVertexArray(model.vao);

  gl.bindBuffer(gl.ARRAY_BUFFER, model.positionBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, model.normalBuffer);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, model.uvBuffer);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, model.eyeBuffer);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, model.indexBuffer);
  gl.bindVertexArray(null);

  model.surfaceSample = (u, v) => sampleSurfaceUV(model, u, v);
  model.sampleSurfacePoint = (localDir) => sampleSurfacePoint(model, localDir);
  return model;
}

function sampleSurfaceUV(model, u, v) {
  if (!model.positions || !model.normals || !model.uvs) {
    return { pos: [0, 0, 0], normal: [0, 1, 0], u: 0, v: 0 };
  }

  const uu = wrapU(u);
  const vv = clampV(v);
  const fu = uu * LON;
  const fv = vv * LAT;
  const i0 = Math.min(Math.floor(fu), LON);
  const i1 = Math.min(i0 + 1, LON);
  const j0 = Math.min(Math.floor(fv), LAT);
  const j1 = Math.min(j0 + 1, LAT);
  const tu = fu - i0;
  const tv = fv - j0;

  const a = j0 * GRID_W + i0;
  const b = j0 * GRID_W + i1;
  const c = j1 * GRID_W + i0;
  const d = j1 * GRID_W + i1;

  const p0 = model.positions;
  const n0 = model.normals;
  const pos = [0, 0, 0];
  const normal = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const top = lerp(p0[a * 3 + k], p0[b * 3 + k], tu);
    const bottom = lerp(p0[c * 3 + k], p0[d * 3 + k], tu);
    pos[k] = lerp(top, bottom, tv);

    const nTop = lerp(n0[a * 3 + k], n0[b * 3 + k], tu);
    const nBottom = lerp(n0[c * 3 + k], n0[d * 3 + k], tu);
    normal[k] = lerp(nTop, nBottom, tv);
  }
  const unitNormal = normalizeOrFallback(normal, normalizeOrFallback(pos));
  return {
    pos,
    normal: unitNormal,
    position: pos,
    localPos: pos,
    localNormal: unitNormal,
    u: uu,
    v: vv,
  };
}

function buildMaskSurfaceCache(model) {
  const cache = new Float32Array(MASK_W * MASK_H * 3);
  for (let y = 0; y < MASK_H; y++) {
    const v = (y + 0.5) / MASK_H;
    for (let x = 0; x < MASK_W; x++) {
      const u = (x + 0.5) / MASK_W;
      const sample = sampleSurfaceUV(model, u, v);
      const index = (y * MASK_W + x) * 3;
      cache[index] = sample.pos[0];
      cache[index + 1] = sample.pos[1];
      cache[index + 2] = sample.pos[2];
    }
  }
  return cache;
}

function buildShape(model, variety, seed) {
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const sizeJitter = 0.965 + rng() * 0.07;
  const rx = 0.75 * variety.elongation * sizeJitter * 0.94;
  const ry = 0.50 * sizeJitter;
  const rz = 0.50 * sizeJitter;
  const phase = rng() * Math.PI * 2;
  const bendY = -0.060 - rng() * 0.050;
  const bendZ = (rng() - 0.5) * 0.16;
  const kidney = (rng() - 0.5) * 0.11;
  const offset = [rng() * 37.0, rng() * 37.0, rng() * 37.0];

  const eyes = [];
  const eyeCount = 5 + Math.floor(rng() * 5);
  let attempts = 0;
  while (eyes.length < eyeCount && attempts++ < 80) {
    const y = clamp(rng() * 1.55 - 0.42, -0.92, 0.97);
    const phi = rng() * Math.PI * 2;
    const horizontal = Math.sqrt(Math.max(0, 1 - y * y));
    const dir = normalizeOrFallback([horizontal * Math.cos(phi), y, horizontal * Math.sin(phi)]);
    let tooClose = false;
    for (const eye of eyes) {
      const dot = dir[0] * eye.dir[0] + dir[1] * eye.dir[1] + dir[2] * eye.dir[2];
      if (dot > 0.965) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    eyes.push({
      dir,
      radius: 0.105 + rng() * 0.055,
      depth: 0.018 + rng() * 0.018,
      phase: rng() * Math.PI * 2,
    });
  }
  while (eyes.length < 5) {
    const a = eyes.length * 2.399963;
    eyes.push({
      dir: normalizeOrFallback([Math.cos(a), 0.25 + eyes.length * 0.1, Math.sin(a)]),
      radius: 0.12,
      depth: 0.024,
      phase: a,
    });
  }

  const rootNubs = [];
  for (const side of [-1, 1]) {
    const phi = rng() * Math.PI * 2;
    rootNubs.push({
      dir: normalizeOrFallback([side, (rng() - 0.5) * 0.16, Math.sin(phi) * 0.12]),
      radius: 0.12 + rng() * 0.045,
      depth: 0.018 + rng() * 0.016,
    });
  }

  function eyeProfile(d) {
    let cavity = 0;
    let rim = 0;
    for (const eye of eyes) {
      const dot = clamp(d[0] * eye.dir[0] + d[1] * eye.dir[1] + d[2] * eye.dir[2], -1, 1);
      const angle = Math.acos(dot);
      const q = angle / eye.radius;
      cavity = Math.max(cavity, Math.exp(-q * q * 1.65));
      const rimQ = (angle - eye.radius * 1.02) / (eye.radius * 0.32);
      rim = Math.max(rim, Math.exp(-rimQ * rimQ));
    }
    return [cavity, rim];
  }

  function rawSurface(u, v) {
    const phi = u * Math.PI * 2;
    const theta = v * Math.PI;
    const st = Math.sin(theta);
    const ct = Math.cos(theta);
    const d = [st * Math.cos(phi), ct, st * Math.sin(phi)];

    const nx = d[0] * 2.25 + offset[0];
    const ny = d[1] * 2.25 + offset[1];
    const nz = d[2] * 2.25 + offset[2];
    const broad = fbm3D(nx, ny, nz, 4);
    const lobe = fbm3D(d[0] * 4.7 + offset[2], d[1] * 4.7 + offset[0], d[2] * 4.7 + offset[1], 3);
    const fine = noise3D(d[0] * 13.0 + offset[1], d[1] * 13.0 + offset[2], d[2] * 13.0 + offset[0]);
    let radial = 1.0 + (broad - 0.5) * variety.bumpAmp * 1.35 + (lobe - 0.5) * 0.062 + (fine - 0.5) * 0.014;
    const endTaper = 1.0 - 0.12 * smoothstep(0.62, 1.0, Math.abs(d[0]));
    radial *= endTaper;

    for (const eye of eyes) {
      const dot = clamp(d[0] * eye.dir[0] + d[1] * eye.dir[1] + d[2] * eye.dir[2], -1, 1);
      const angle = Math.acos(dot);
      const q = angle / eye.radius;
      radial -= eye.depth * Math.exp(-q * q * 1.65);
      const rimQ = (angle - eye.radius * 0.92) / (eye.radius * 0.34);
      radial += eye.depth * 0.24 * Math.exp(-rimQ * rimQ);
    }

    for (const nub of rootNubs) {
      const dot = clamp(d[0] * nub.dir[0] + d[1] * nub.dir[1] + d[2] * nub.dir[2], -1, 1);
      const angle = Math.acos(dot);
      const q = angle / nub.radius;
      radial += nub.depth * Math.exp(-q * q * 1.35);
    }

    const x = d[0];
    const arch = Math.max(0, 1 - x * x);
    let px = rx * d[0] * radial;
    let py = ry * d[1] * radial;
    let pz = rz * d[2] * radial;

    // Gentle banana/kidney bow and a slightly asymmetric full lobe.
    py += bendY * arch + Math.sin(x * Math.PI + phase) * 0.018 * arch;
    pz += bendZ * arch + Math.sin(x * 2.35 + phase) * 0.036 * arch;
    px += kidney * d[1] * arch + Math.sin(d[2] * 3.2 + phase) * 0.016 * arch;
    px += d[0] * (lobe - 0.5) * 0.035;

    // Smoothly compress the underside into a believable resting plane.
    const under = smoothstep(0, 1, clamp((-py - 0.42) / 0.26, 0, 1));
    py = lerp(py, -0.42 + (py + 0.42) * 0.35, under);

    return [px, py, pz];
  }

  return {
    rawSurface,
    eyeProfile,
    centerShift: [0, 0, 0],
    restOffsetY: 0,
    yScale: 1,
    eyes,
    rootNubs,
    rx,
    ry,
    rz,
  };
}

function shiftedSurface(shape, u, v) {
  const p = shape.rawSurface(u, v);
  return [
    p[0] - shape.centerShift[0],
    (p[1] - shape.centerShift[1]) * shape.yScale + shape.restOffsetY,
    p[2] - shape.centerShift[2],
  ];
}

function parametricNormal(shape, u, v, radialHint) {
  if (v <= 1e-7) return [0, 1, 0];
  if (v >= 1 - 1e-7) return [0, -1, 0];

  const epsU = 1 / (LON * 3);
  const epsV = 1 / (LAT * 3);
  const pu0 = shiftedSurface(shape, u - epsU, v);
  const pu1 = shiftedSurface(shape, u + epsU, v);
  const pv0 = shiftedSurface(shape, u, v - epsV);
  const pv1 = shiftedSurface(shape, u, v + epsV);
  const du = [pu1[0] - pu0[0], pu1[1] - pu0[1], pu1[2] - pu0[2]];
  const dv = [pv1[0] - pv0[0], pv1[1] - pv0[1], pv1[2] - pv0[2]];
  let n = normalizeOrFallback(v3.cross(du, dv), normalizeOrFallback(radialHint));
  const hint = normalizeOrFallback(radialHint);
  if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) {
    n = [-n[0], -n[1], -n[2]];
  }
  return n;
}

function uploadGeometry(model, gl) {
  gl.bindVertexArray(model.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, model.positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, model.positions, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, model.normalBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, model.normals, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, model.uvBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, model.uvs, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, model.eyeBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, model.eyeData, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, model.indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.indices, gl.DYNAMIC_DRAW);
  gl.bindVertexArray(null);
}

function computeBounds(model) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const p = model.positions;
  for (let i = 0; i < p.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p[i + k]);
      max[k] = Math.max(max[k], p[i + k]);
    }
  }
  const center = [
    (min[0] + max[0]) * 0.5,
    (min[1] + max[1]) * 0.5,
    (min[2] + max[2]) * 0.5,
  ];
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  model.bounds = { min, max, center, size };
  model.shadowInfo = {
    rx: size[0] * 0.5,
    rz: size[2] * 0.5,
    x: center[0],
    z: center[2],
  };

  let radiusSq = 0;
  for (let i = 0; i < p.length; i += 3) {
    const dx = p[i] - center[0];
    const dy = p[i + 1] - center[1];
    const dz = p[i + 2] - center[2];
    radiusSq = Math.max(radiusSq, dx * dx + dy * dy + dz * dz);
  }
  model.boundingSphere = { center, radius: Math.sqrt(radiusSq) };
}

function createStarterCrack(model, seed) {
  const rng = mulberry32((seed ^ 0x85ebca6b) >>> 0);
  const crackSeed = (seed ^ 0xc2b2ae35) >>> 0;
  model.crackSeed = crackSeed;

  const dir = normalizeOrFallback([
    0.08 + (rng() - 0.5) * 0.16,
    0.82 + rng() * 0.12,
    0.56 + rng() * 0.12,
  ]);
  const centerSample = sampleSurfacePoint(model, dir);
  if (!centerSample) return;

  const center = centerSample.localPos;
  const normal = centerSample.localNormal;
  const xAxis = [1, 0, 0];
  const projection = xAxis[0] * normal[0] + xAxis[1] * normal[1] + xAxis[2] * normal[2];
  let longAxis = normalizeOrFallback([
    xAxis[0] - normal[0] * projection,
    xAxis[1] - normal[1] * projection,
    xAxis[2] - normal[2] * projection,
  ], [0, 0, 1]);
  let shortAxis = normalizeOrFallback(v3.cross(normal, longAxis));
  if (Math.abs(shortAxis[1]) > 0.92) shortAxis = normalizeOrFallback(v3.cross(longAxis, normal));

  const baseLength = 0.47 * (0.92 + rng() * 0.16);
  const baseWidth = 0.255 * (0.92 + rng() * 0.16);
  const curvePhase = rng() * Math.PI * 2;
  const noiseOffset = [rng() * 41, rng() * 41, rng() * 41];
  const targetPercent = 4.35 + rng() * 1.15;
  const mask = model.peelMask;
  const surface = model.maskSurfacePositions;

  function fillAtScale(scale) {
    mask.fill(0);
    const halfLength = baseLength * scale;
    const halfWidth = baseWidth * scale;
    for (let y = 0; y < MASK_H; y++) {
      for (let x = 0; x < MASK_W; x++) {
        const surfaceIndex = (y * MASK_W + x) * 3;
        const dx = surface[surfaceIndex] - center[0];
        const dy = surface[surfaceIndex + 1] - center[1];
        const dz = surface[surfaceIndex + 2] - center[2];
        const a = (dx * longAxis[0] + dy * longAxis[1] + dz * longAxis[2]) / halfLength;
        let b = (dx * shortAxis[0] + dy * shortAxis[1] + dz * shortAxis[2]) / halfWidth;
        b -= 0.16 * Math.sin(a * 2.5 + curvePhase) + 0.07 * a * a;
        const profile = 0.34 + 0.66 * Math.pow(Math.max(0, 1 - a * a), 0.42);
        const field = Math.sqrt(a * a + (b / profile) * (b / profile));
        const n = fbm3D(
          surface[surfaceIndex] * 10.5 + noiseOffset[0],
          surface[surfaceIndex + 1] * 10.5 + noiseOffset[1],
          surface[surfaceIndex + 2] * 10.5 + noiseOffset[2],
          3,
        );
        const fine = noise3D(
          surface[surfaceIndex] * 34.0 + noiseOffset[2],
          surface[surfaceIndex + 1] * 34.0 + noiseOffset[0],
          surface[surfaceIndex + 2] * 34.0 + noiseOffset[1],
        );
        const threshold = 1.0 + (n - 0.5) * 0.56 + (fine - 0.5) * 0.24 + Math.sin(a * 10.0 + curvePhase) * 0.055;
        if (field < threshold) mask[y * MASK_W + x] = 255;
      }
    }
    return getPeeledPercent(model, true);
  }

  let lo = 0.62;
  let hi = 1.75;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) * 0.5;
    const pct = fillAtScale(mid);
    if (pct < targetPercent) lo = mid;
    else hi = mid;
  }
  let bestScale = (lo + hi) * 0.5;
  let bestDiff = Infinity;
  for (const scale of [bestScale, 0.78, 0.9, 1.02, 1.14, 1.28, 1.42]) {
    const pct = fillAtScale(scale);
    const diff = Math.abs(pct - targetPercent);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestScale = scale;
    }
  }
  fillAtScale(bestScale);

  model.crackCenterLocal = center.slice();
  model.peeledPercent = getPeeledPercent(model);
  uploadPeelMask(model, model.gl);
}

export function generatePotato(model, varietyIdx, seed) {
  if (!model) throw new Error('generatePotato requires a potato model');
  const varietyCount = VARIETIES.length;
  const vi = ((Math.trunc(varietyIdx) || 0) % varietyCount + varietyCount) % varietyCount;
  const numericSeed = Number.isFinite(Number(seed)) ? (Number(seed) >>> 0) : 1;
  const variety = VARIETIES[vi];
  const shape = buildShape(model, variety, numericSeed);

  model.varietyIdx = vi;
  model.seed = numericSeed;
  model.variety = variety;
  model.eyes = shape.eyes;
  model.rootNubs = shape.rootNubs;
  model.positions = new Float32Array(VERTEX_COUNT * 3);
  model.normals = new Float32Array(VERTEX_COUNT * 3);
  model.uvs = new Float32Array(VERTEX_COUNT * 2);
  model.eyeData = new Float32Array(VERTEX_COUNT * 2);
  model.indices = new Uint16Array(LON * LAT * 6);

  const rawMin = [Infinity, Infinity, Infinity];
  const rawMax = [-Infinity, -Infinity, -Infinity];
  for (let j = 0; j <= LAT; j++) {
    const v = j / LAT;
    for (let i = 0; i <= LON; i++) {
      const u = i / LON;
      const p = shape.rawSurface(u, v);
      for (let k = 0; k < 3; k++) {
        rawMin[k] = Math.min(rawMin[k], p[k]);
        rawMax[k] = Math.max(rawMax[k], p[k]);
      }
    }
  }
  shape.centerShift = [
    (rawMin[0] + rawMax[0]) * 0.5,
    (rawMin[1] + rawMax[1]) * 0.5,
    (rawMin[2] + rawMax[2]) * 0.5,
  ];
  const rawHalfHeight = (rawMax[1] - rawMin[1]) * 0.5;
  shape.yScale = rawHalfHeight > 0.505 ? 0.505 / rawHalfHeight : 1;
  // Keep the smaller baked potato in contact with the kraft paper rather than
  // floating above it after the proportion pass.
  shape.restOffsetY = TABLE_Y + rawHalfHeight * shape.yScale + 0.008;

  for (let j = 0; j <= LAT; j++) {
    const v = j / LAT;
    for (let i = 0; i <= LON; i++) {
      const u = i / LON;
      const index = j * GRID_W + i;
      const p = shiftedSurface(shape, u, v);
      model.positions[index * 3] = p[0];
      model.positions[index * 3 + 1] = p[1];
      model.positions[index * 3 + 2] = p[2];
      model.uvs[index * 2] = u;
      model.uvs[index * 2 + 1] = v;
      const phi = u * Math.PI * 2;
      const theta = v * Math.PI;
      const st = Math.sin(theta);
      const d = [st * Math.cos(phi), Math.cos(theta), st * Math.sin(phi)];
      const eye = shape.eyeProfile(d);
      model.eyeData[index * 2] = eye[0];
      model.eyeData[index * 2 + 1] = eye[1];
      const n = parametricNormal(shape, u, v, p);
      model.normals[index * 3] = n[0];
      model.normals[index * 3 + 1] = n[1];
      model.normals[index * 3 + 2] = n[2];
    }
  }

  // Average the duplicated seam normals so lighting has no visible join.
  for (let j = 0; j <= LAT; j++) {
    const a = j * GRID_W;
    const b = j * GRID_W + LON;
    const n = normalizeOrFallback([
      model.normals[a * 3] + model.normals[b * 3],
      model.normals[a * 3 + 1] + model.normals[b * 3 + 1],
      model.normals[a * 3 + 2] + model.normals[b * 3 + 2],
    ]);
    for (const index of [a, b]) {
      model.normals[index * 3] = n[0];
      model.normals[index * 3 + 1] = n[1];
      model.normals[index * 3 + 2] = n[2];
    }
  }

  let offset = 0;
  for (let j = 0; j < LAT; j++) {
    for (let i = 0; i < LON; i++) {
      const a = j * GRID_W + i;
      const b = a + 1;
      const c = a + GRID_W;
      const d = c + 1;
      model.indices[offset++] = a;
      model.indices[offset++] = b;
      model.indices[offset++] = c;
      model.indices[offset++] = b;
      model.indices[offset++] = d;
      model.indices[offset++] = c;
    }
  }

  model.surfaceSample = (u, v) => sampleSurfaceUV(model, u, v);
  model.sampleSurfacePoint = (localDir) => sampleSurfacePoint(model, localDir);
  if (!model.peelMask || model.peelMask.length !== MASK_W * MASK_H) {
    model.peelMask = new Uint8Array(MASK_W * MASK_H);
  }
  computeBounds(model);
  model.maskSurfacePositions = buildMaskSurfaceCache(model);
  uploadGeometry(model, model.gl);

  model.peelMask.fill(0);
  model.peeledPercent = 0;
  model._peeledWeight = 0;
  model.crackCenterLocal = [0, 0, 0];
  createStarterCrack(model, numericSeed);
  model._peeledWeight = null;
  model.peeledPercent = getPeeledPercent(model);
  return model;
}

function maskCoords(u, v) {
  const x = Math.min(MASK_W - 1, Math.max(0, Math.floor(wrapU(u) * MASK_W)));
  const y = Math.min(MASK_H - 1, Math.max(0, Math.floor(clampV(v) * MASK_H)));
  return { x, y, index: y * MASK_W + x };
}

function isMaskPeeled(model, u, v) {
  const { index } = maskCoords(u, v);
  return model.peelMask[index] >= 128;
}

function nearPeelBoundary(model, u, v) {
  if (!model.peelMask) return false;
  const { x, y } = maskCoords(u, v);
  const centerPeeled = model.peelMask[y * MASK_W + x] >= 128;
  if (!centerPeeled) return true;

  const radius = 2;
  const radiusSq = radius * radius;
  for (let dy = -radius; dy <= radius; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= MASK_H) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radiusSq) continue;
      const nx = ((x + dx) % MASK_W + MASK_W) % MASK_W;
      const peeled = model.peelMask[ny * MASK_W + nx] >= 128;
      if (peeled !== centerPeeled) return true;
    }
  }
  return false;
}

export function raycastPotato(model, rayOriginWorld, rayDirWorld, rotMat) {
  if (!model || !model.positions || !model.indices || !model.peelMask) return null;
  if (!rayOriginWorld || !rayDirWorld) return null;

  const worldDir = normalizeOrFallback(rayDirWorld, [0, 0, 0]);
  if (Math.hypot(worldDir[0], worldDir[1], worldDir[2]) < 0.5) return null;

  const matrix = rotMat || m4.identity();
  const inverseRotation = m4.transpose3x3(matrix);
  const relOrigin = [
    rayOriginWorld[0] - POTATO_CENTER[0],
    rayOriginWorld[1] - POTATO_CENTER[1],
    rayOriginWorld[2] - POTATO_CENTER[2],
  ];
  const origin = m4.transformDir(inverseRotation, relOrigin);
  const dir = normalizeOrFallback(m4.transformDir(inverseRotation, worldDir));

  const sphere = model.boundingSphere;
  if (sphere) {
    const oc = [
      origin[0] - sphere.center[0],
      origin[1] - sphere.center[1],
      origin[2] - sphere.center[2],
    ];
    const b = oc[0] * dir[0] + oc[1] * dir[1] + oc[2] * dir[2];
    const c = oc[0] * oc[0] + oc[1] * oc[1] + oc[2] * oc[2] - sphere.radius * sphere.radius;
    const discriminant = b * b - c;
    if (discriminant < 0) return null;
    const root = Math.sqrt(discriminant);
    const far = -b + root;
    if (far < EPSILON) return null;
  }

  const positions = model.positions;
  const normals = model.normals;
  const uvs = model.uvs;
  const indices = model.indices;
  let bestT = Infinity;
  let bestA = 0;
  let bestB = 0;
  let bestC = 0;
  let bestU = 0;
  let bestV = 0;

  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i] * 3;
    const ib = indices[i + 1] * 3;
    const ic = indices[i + 2] * 3;

    const e1x = positions[ib] - positions[ia];
    const e1y = positions[ib + 1] - positions[ia + 1];
    const e1z = positions[ib + 2] - positions[ia + 2];
    const e2x = positions[ic] - positions[ia];
    const e2y = positions[ic + 1] - positions[ia + 1];
    const e2z = positions[ic + 2] - positions[ia + 2];

    const px = dir[1] * e2z - dir[2] * e2y;
    const py = dir[2] * e2x - dir[0] * e2z;
    const pz = dir[0] * e2y - dir[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-10) continue;
    const invDet = 1 / det;

    const tx = origin[0] - positions[ia];
    const ty = origin[1] - positions[ia + 1];
    const tz = origin[2] - positions[ia + 2];
    const u = (tx * px + ty * py + tz * pz) * invDet;
    if (u < -1e-7 || u > 1 + 1e-7) continue;

    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;
    const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) * invDet;
    if (v < -1e-7 || u + v > 1 + 1e-7) continue;

    const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
    if (t <= EPSILON || t >= bestT) continue;

    bestT = t;
    bestA = ia;
    bestB = ib;
    bestC = ic;
    bestU = u;
    bestV = v;
  }

  if (!Number.isFinite(bestT)) return null;

  const w = 1 - bestU - bestV;
  const localPos = [
    origin[0] + dir[0] * bestT,
    origin[1] + dir[1] * bestT,
    origin[2] + dir[2] * bestT,
  ];
  const localNormal = normalizeOrFallback([
    normals[bestA] * w + normals[bestB] * bestU + normals[bestC] * bestV,
    normals[bestA + 1] * w + normals[bestB + 1] * bestU + normals[bestC + 1] * bestV,
    normals[bestA + 2] * w + normals[bestB + 2] * bestU + normals[bestC + 2] * bestV,
  ], normalizeOrFallback(localPos));

  const ia = bestA / 3;
  const ib = bestB / 3;
  const ic = bestC / 3;
  const u = wrapU(uvs[ia * 2] * w + uvs[ib * 2] * bestU + uvs[ic * 2] * bestV);
  const v = clampV(uvs[ia * 2 + 1] * w + uvs[ib * 2 + 1] * bestU + uvs[ic * 2 + 1] * bestV);
  const worldPos = m4.transformPoint(matrix, localPos);
  const worldNormal = normalizeOrFallback(m4.transformDir(matrix, localNormal));

  return {
    dist: bestT,
    localPos,
    localNormal,
    worldPos,
    worldNormal,
    u,
    v,
    isPeeled: isMaskPeeled(model, u, v),
    nearEdge: nearPeelBoundary(model, u, v),
  };
}

export function sampleSurfacePoint(model, localDir) {
  if (!model || !localDir) return null;
  const dir = normalizeOrFallback(localDir, [0, 0, 0]);
  if (Math.hypot(dir[0], dir[1], dir[2]) < 0.5) return null;

  const hit = raycastPotato(model, [0, 0, 0], dir, m4.identity());
  if (hit) {
    return {
      localPos: hit.localPos,
      localNormal: hit.localNormal,
      pos: hit.localPos,
      normal: hit.localNormal,
      u: hit.u,
      v: hit.v,
    };
  }

  // Numerical fallback for extremely grazing directions.
  const v = Math.acos(clamp(dir[1], -1, 1)) / Math.PI;
  const u = wrapU(Math.atan2(dir[2], dir[0]) / (Math.PI * 2));
  const sample = model.surfaceSample(u, v);
  return {
    localPos: sample.pos,
    localNormal: sample.normal,
    pos: sample.pos,
    normal: sample.normal,
    u: sample.u,
    v: sample.v,
  };
}

export function getPeeledPercent(model, forceRecompute = false) {
  if (!model || !model.peelMask) return 0;
  let peeledWeight = model._peeledWeight;
  if (forceRecompute || !Number.isFinite(peeledWeight)) {
    peeledWeight = 0;
    const mask = model.peelMask;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] >= 128) peeledWeight += MASK_WEIGHTS[i];
    }
    model._peeledWeight = peeledWeight;
  }
  let percent = MASK_WEIGHT_TOTAL > 0 ? (peeledWeight / MASK_WEIGHT_TOTAL) * 100 : 0;
  if (percent >= 96.5) percent = 100;
  percent = clamp(percent, 0, 100);
  model.peeledPercent = Math.round(percent * 100) / 100;
  return model.peeledPercent;
}

export function measureLocalSkin(model, localCenter, radiusLocal = 0.24) {
  if (!model || !model.peelMask || !(radiusLocal > 0) || !localCenter) {
    return { unpeeledCount: 0, totalCount: 0, coverage: 0, areaPct: 0, span: 0 };
  }
  const centerSample = sampleSurfacePoint(model, localCenter);
  if (!centerSample) {
    return { unpeeledCount: 0, totalCount: 0, coverage: 0, areaPct: 0, span: 0 };
  }
  const center = centerSample.localPos;
  const radius = Math.max(0.01, radiusLocal);
  const mask = model.peelMask;
  const surface = model.maskSurfacePositions;

  const sizes = model.bounds?.size;
  const minRadius = sizes ? Math.max(0.12, Math.min(sizes[0], sizes[1], sizes[2]) * 0.5) : 0.5;
  const angularRadius = Math.min(Math.PI, radius * 1.35 / minRadius);
  const sinTheta = Math.max(0.06, Math.sin(centerSample.v * Math.PI));
  const vRadius = angularRadius / Math.PI + 2 / MASK_H;
  const uRadius = angularRadius / (Math.PI * 2 * sinTheta) + 2 / MASK_W;
  const yStart = Math.max(0, Math.floor((centerSample.v - vRadius) * MASK_H));
  const yEnd = Math.min(MASK_H - 1, Math.ceil((centerSample.v + vRadius) * MASK_H));

  let unpeeledCount = 0;
  let totalCount = 0;
  let unpeeledWeight = 0;
  let totalWeight = 0;
  let maxUnpeeledDist = 0;

  for (let y = yStart; y <= yEnd; y++) {
    const v = (y + 0.5) / MASK_H;
    for (let x = 0; x < MASK_W; x++) {
      const u = (x + 0.5) / MASK_W;
      const deltaU = Math.abs(wrapU(u - centerSample.u));
      if (Math.min(deltaU, 1 - deltaU) > uRadius) continue;
      const index = y * MASK_W + x;
      const surfaceIndex = index * 3;
      let px;
      let py;
      let pz;
      if (surface) {
        px = surface[surfaceIndex];
        py = surface[surfaceIndex + 1];
        pz = surface[surfaceIndex + 2];
      } else {
        const fallback = model.surfaceSample(u, v).pos;
        px = fallback[0];
        py = fallback[1];
        pz = fallback[2];
      }
      const dx = px - center[0];
      const dy = py - center[1];
      const dz = pz - center[2];
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (distance > radius) continue;

      const w = MASK_WEIGHTS[index];
      totalCount++;
      totalWeight += w;
      if (mask[index] < 128) {
        unpeeledCount++;
        unpeeledWeight += w;
        if (distance > maxUnpeeledDist) maxUnpeeledDist = distance;
      }
    }
  }

  return {
    unpeeledCount,
    totalCount,
    coverage: totalWeight > 0 ? unpeeledWeight / totalWeight : 0,
    areaPct: MASK_WEIGHT_TOTAL > 0 ? (unpeeledWeight / MASK_WEIGHT_TOTAL) * 100 : 0,
    span: maxUnpeeledDist,
  };
}

function applyPeelBrush(model, localCenter, radiusLocal, raggedSeed) {
  if (!(radiusLocal > 0) || !localCenter) return { changed: 0, weight: 0 };
  const centerSample = sampleSurfacePoint(model, localCenter);
  if (!centerSample) return { changed: 0, weight: 0 };
  const center = centerSample.localPos;
  const radius = Math.max(0.0001, radiusLocal);
  const seed = Number(raggedSeed) || 0;
  const mask = model.peelMask;
  const surface = model.maskSurfacePositions;
  let changed = 0;
  let weight = 0;

  // Conservative UV bounds avoid scanning all 256 x 192 texels for every
  // small peel stroke; the exact 3D distance test below remains authoritative.
  const sizes = model.bounds?.size;
  const minRadius = sizes ? Math.max(0.12, Math.min(sizes[0], sizes[1], sizes[2]) * 0.5) : 0.5;
  const angularRadius = Math.min(Math.PI, radius * 1.35 / minRadius);
  const sinTheta = Math.max(0.06, Math.sin(centerSample.v * Math.PI));
  const vRadius = angularRadius / Math.PI + 2 / MASK_H;
  const uRadius = angularRadius / (Math.PI * 2 * sinTheta) + 2 / MASK_W;
  const yStart = Math.max(0, Math.floor((centerSample.v - vRadius) * MASK_H));
  const yEnd = Math.min(MASK_H - 1, Math.ceil((centerSample.v + vRadius) * MASK_H));

  for (let y = yStart; y <= yEnd; y++) {
    const v = (y + 0.5) / MASK_H;
    for (let x = 0; x < MASK_W; x++) {
      const u = (x + 0.5) / MASK_W;
      const deltaU = Math.abs(wrapU(u - centerSample.u));
      if (Math.min(deltaU, 1 - deltaU) > uRadius) continue;
      const index = y * MASK_W + x;
      if (mask[index] >= 128) continue;
      const surfaceIndex = index * 3;
      let px;
      let py;
      let pz;
      if (surface) {
        px = surface[surfaceIndex];
        py = surface[surfaceIndex + 1];
        pz = surface[surfaceIndex + 2];
      } else {
        const fallback = model.surfaceSample(u, v).pos;
        px = fallback[0];
        py = fallback[1];
        pz = fallback[2];
      }
      const dx = px - center[0];
      const dy = py - center[1];
      const dz = pz - center[2];
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (distance > radius * 1.12) continue;

      const n = noise3D(
        px * 14.0 + seed * 0.137,
        py * 14.0 + seed * 0.173,
        pz * 14.0 + seed * 0.211,
      );
      if (distance > radius * (0.84 + (n - 0.5) * 0.34 + 0.08)) continue;
      const fine = noise3D(
        px * 37.0 + seed * 0.097,
        py * 37.0 + seed * 0.127,
        pz * 37.0 + seed * 0.157,
      );
      const ragged = 0.84 + (n - 0.5) * 0.34 + (fine - 0.5) * 0.16;
      if (distance <= radius * ragged) {
        mask[index] = 255;
        changed++;
        weight += MASK_WEIGHTS[index];
      }
    }
  }
  return { changed, weight };
}

export function markPeeledRegion(model, gl, localCenter, radiusLocal, raggedSeed = 0) {
  if (!model || !model.peelMask) return { changed: 0, areaPct: 0, peeledPercent: 0 };
  const result = applyPeelBrush(model, localCenter, radiusLocal, raggedSeed);
  const changed = result.changed;
  const areaPct = MASK_WEIGHT_TOTAL > 0 ? (result.weight / MASK_WEIGHT_TOTAL) * 100 : 0;
  if (changed > 0) {
    if (Number.isFinite(model._peeledWeight)) {
      model._peeledWeight += result.weight;
    }
    uploadPeelMask(model, gl);
    getPeeledPercent(model);
  }
  return { changed, areaPct, peeledPercent: model.peeledPercent };
}

export function markPeeledStroke(model, gl, localPoints, widthLocal) {
  if (!model || !model.peelMask || !Array.isArray(localPoints) || localPoints.length === 0) {
    return { changed: 0, areaPct: 0, peeledPercent: model ? model.peeledPercent : 0 };
  }
  const radius = Math.max(0.0001, widthLocal * 0.5);
  let changed = 0;
  let weight = 0;
  let strokeIndex = 0;

  const points = localPoints.filter((p) => p && p.length >= 3 && p.slice(0, 3).every(finiteNumber));
  if (points.length === 0) return { changed: 0, areaPct: 0, peeledPercent: model.peeledPercent };

  const brush = (p, variation) => {
    const r = radius * (0.94 + 0.1 * Math.sin(variation * 1.7));
    const res = applyPeelBrush(model, p, r, variation * 0.73 + 11);
    changed += res.changed;
    weight += res.weight;
    strokeIndex++;
  };

  brush(points[0], 0);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const distance = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const steps = clamp(Math.ceil(distance / Math.max(0.001, radius * 0.42)), 1, 96);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      brush([
        lerp(a[0], b[0], t),
        lerp(a[1], b[1], t),
        lerp(a[2], b[2], t),
      ], strokeIndex);
    }
  }

  const areaPct = MASK_WEIGHT_TOTAL > 0 ? (weight / MASK_WEIGHT_TOTAL) * 100 : 0;
  if (changed > 0) {
    if (Number.isFinite(model._peeledWeight)) {
      model._peeledWeight += weight;
    }
    uploadPeelMask(model, gl);
    getPeeledPercent(model);
  }
  return { changed, areaPct, peeledPercent: model.peeledPercent };
}

export function drawPotato(gl, model, cam, rotMat, sunDir, time) {
  if (!gl || !model || !model.program || !cam) return;
  const variety = model.variety || VARIETIES[model.varietyIdx || 0];
  const uniforms = model.uniforms;

  gl.useProgram(model.program);
  gl.bindVertexArray(model.vao);

  gl.uniformMatrix4fv(uniforms.uViewProj, false, cam.viewProj);
  gl.uniformMatrix4fv(uniforms.uModel, false, rotMat || m4.identity());
  gl.uniform3fv(uniforms.uCamPos, cam.eye || [0, 0, 4]);
  gl.uniform3fv(uniforms.uSunDir, sunDir || [-0.44, 0.83, 0.34]);
  gl.uniform3fv(uniforms.uSkinDark, variety.skinDark);
  gl.uniform3fv(uniforms.uSkinLight, variety.skinLight);
  gl.uniform3fv(uniforms.uSkinInner, variety.skinInner);
  gl.uniform3fv(uniforms.uFleshBase, variety.fleshBase);
  gl.uniform3fv(uniforms.uFleshWarm, variety.fleshWarm);
  gl.uniform1f(uniforms.uFleshGolden, model.varietyIdx === 0 ? 1 : (model.varietyIdx === 3 ? 0.8 : 0));
  gl.uniform1f(uniforms.uVariety, model.varietyIdx || 0);
  gl.uniform1f(uniforms.uCharAmount, variety.charAmount);
  gl.uniform1f(uniforms.uSeed, model.seed || 0);
  gl.uniform1f(uniforms.uTime, finiteNumber(time) ? time : 0);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, model.peelTexture);
  gl.uniform1i(uniforms.uPeelMask, 0);

  gl.drawElements(gl.TRIANGLES, model.indexCount, gl.UNSIGNED_SHORT, 0);
  gl.bindVertexArray(null);
}

function drawThumbnailBodyPath(ctx, varietyIdx) {
  const bend = [-0.08, 0.04, -0.04, 0.08][varietyIdx % 4];
  ctx.beginPath();
  ctx.moveTo(-35, 1);
  ctx.bezierCurveTo(-36, -9, -27, -17, -13, -18);
  ctx.bezierCurveTo(-2, -19, 7, -15 + bend * 8, 18, -14);
  ctx.bezierCurveTo(29, -13, 36, -7, 36, 1);
  ctx.bezierCurveTo(36, 10, 28, 17, 15, 18);
  ctx.bezierCurveTo(2, 19, -7, 15 + bend * 8, -18, 15);
  ctx.bezierCurveTo(-29, 14, -35, 9, -35, 1);
  ctx.closePath();
}

function thumbnailCrackPath(ctx, scale = 1) {
  ctx.beginPath();
  ctx.moveTo(-17 * scale, -1 * scale);
  ctx.bezierCurveTo(-14 * scale, -6 * scale, -8 * scale, -6 * scale, -4 * scale, -4 * scale);
  ctx.bezierCurveTo(1 * scale, -2 * scale, 3 * scale, -7 * scale, 8 * scale, -5 * scale);
  ctx.bezierCurveTo(12 * scale, -4 * scale, 11 * scale, 0, 16 * scale, 1 * scale);
  ctx.bezierCurveTo(12 * scale, 6 * scale, 7 * scale, 3 * scale, 3 * scale, 5 * scale);
  ctx.bezierCurveTo(-2 * scale, 7 * scale, -4 * scale, 3 * scale, -9 * scale, 4 * scale);
  ctx.bezierCurveTo(-14 * scale, 5 * scale, -13 * scale, 1 * scale, -17 * scale, -1 * scale);
  ctx.closePath();
}

export function renderVarietyThumbnail(varietyIdx, canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const count = VARIETIES.length;
  const vi = ((Math.trunc(varietyIdx) || 0) % count + count) % count;
  const variety = VARIETIES[vi];
  canvas.width = 90;
  canvas.height = 90;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 90, 90);
  ctx.save();
  ctx.translate(45, 49);
  ctx.rotate(-0.16 + (vi - 1.5) * 0.018);
  const stretch = 0.92 + variety.elongation * 0.055;
  ctx.scale(stretch, 1);

  // Soft transparent contact shadow.
  ctx.save();
  ctx.globalAlpha = 0.20;
  ctx.fillStyle = '#4b2c16';
  ctx.beginPath();
  ctx.ellipse(0, 17, 34, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Main roasted body.
  const skinGradient = ctx.createLinearGradient(-28, -18, 25, 18);
  skinGradient.addColorStop(0, cssColor(variety.skinLight));
  skinGradient.addColorStop(0.48, cssColor(variety.skinLight.map((c, i) => lerp(c, variety.skinDark[i], 0.28))));
  skinGradient.addColorStop(1, cssColor(variety.skinDark));
  ctx.save();
  ctx.shadowColor = 'rgba(52, 28, 12, 0.28)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 3;
  drawThumbnailBodyPath(ctx, vi);
  ctx.fillStyle = skinGradient;
  ctx.fill();
  ctx.restore();

  // Papery wrinkles and char, clipped to the organic silhouette.
  ctx.save();
  drawThumbnailBodyPath(ctx, vi);
  ctx.clip();
  for (let i = 0; i < 22; i++) {
    const x = -32 + ((i * 17) % 66);
    const y = -14 + ((i * 11) % 29);
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.bezierCurveTo(x - 1, y - 3, x + 3, y + 3, x + 8, y - 1);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 226, 172, 0.16)' : 'rgba(47, 22, 10, 0.20)';
    ctx.lineWidth = i % 4 === 0 ? 1.2 : 0.65;
    ctx.stroke();
  }
  const charCount = Math.round(3 + variety.charAmount * 12);
  for (let i = 0; i < charCount; i++) {
    const x = -28 + ((i * 23) % 57);
    const y = -12 + ((i * 13) % 25);
    ctx.beginPath();
    ctx.ellipse(x, y, 2.4 + (i % 3), 1.4 + (i % 2), i * 0.7, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(24, 12, 7, ${0.10 + variety.charAmount * 0.22})`;
    ctx.fill();
  }
  ctx.restore();

  // Tiny recessed eyes with a papery lower lip.
  const eyeSpots = [
    [-24, -4], [-16, 8], [23, -5], [28, 6], [7, 11],
  ];
  for (let i = 0; i < eyeSpots.length; i++) {
    const [x, y] = eyeSpots[i];
    ctx.beginPath();
    ctx.ellipse(x, y, 1.65, 1.05, -0.35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(38, 18, 8, 0.72)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - 0.25, y - 0.45, 1.15, 0.48, -0.35, Math.PI, Math.PI * 2);
    ctx.strokeStyle = cssColor(variety.skinInner, 0.62);
    ctx.lineWidth = 0.65;
    ctx.stroke();
  }

  // Glowing exposed flesh inside a ragged roasted tear.
  ctx.save();
  ctx.translate(-1, -5);
  ctx.rotate(-0.05);
  ctx.shadowColor = 'rgba(52, 22, 5, 0.48)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1.5;
  thumbnailCrackPath(ctx, 1.08);
  ctx.fillStyle = cssColor(variety.skinDark, 0.92);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  const fleshGradient = ctx.createLinearGradient(-14, -6, 13, 6);
  fleshGradient.addColorStop(0, cssColor(variety.fleshWarm));
  fleshGradient.addColorStop(0.55, cssColor(variety.fleshBase));
  fleshGradient.addColorStop(1, cssColor(variety.fleshBase.map((c, i) => lerp(c, variety.skinInner[i], 0.24))));
  thumbnailCrackPath(ctx, 0.92);
  ctx.fillStyle = fleshGradient;
  ctx.fill();
  ctx.strokeStyle = cssColor(variety.skinInner, 0.95);
  ctx.lineWidth = 1.15;
  ctx.stroke();

  ctx.save();
  thumbnailCrackPath(ctx, 0.88);
  ctx.clip();
  for (let i = 0; i < 18; i++) {
    const x = -15 + ((i * 7) % 30);
    const y = -5 + ((i * 5) % 10);
    ctx.beginPath();
    ctx.arc(x, y, 0.45 + (i % 3) * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? 'rgba(255, 250, 205, 0.42)' : 'rgba(122, 70, 12, 0.20)';
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();

  // Two delicate steam wisps.
  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.strokeStyle = cssColor(variety.fleshWarm, 0.9);
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const x = -5 + i * 9;
    ctx.beginPath();
    ctx.moveTo(x, -13);
    ctx.bezierCurveTo(x - 4, -18, x + 4, -20, x, -25);
    ctx.stroke();
  }
  ctx.restore();

  // Warm top-edge glint.
  ctx.beginPath();
  ctx.moveTo(-27, -10);
  ctx.bezierCurveTo(-17, -17, -4, -16, 7, -13);
  ctx.strokeStyle = 'rgba(255, 231, 183, 0.30)';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
  return canvas;
}
