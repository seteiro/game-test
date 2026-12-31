// Live curled peel petals and ballistic roasted-skin scrap physics.
// Pure math/WebGL2 module: all pointer and audio events are supplied by main.js.

import {
  mulberry32,
  clamp,
  lerp,
  smoothstep,
  v3,
  m4,
  quat,
  compileProgram,
} from './math3d.js';
import { TABLE_Y, POTATO_CENTER, VARIETIES, SUN_DIR } from './contract.js';
import {
  markPeeledRegion,
  markPeeledStroke,
  measureLocalSkin,
  sampleSurfacePoint,
} from './potato_model.js';

const LENGTH_SEGMENTS = 18;
const CROSS_SEGMENTS = 7;
const ROWS = LENGTH_SEGMENTS + 1;
const COLS = CROSS_SEGMENTS + 1;
const VERTEX_COUNT = ROWS * COLS;
const VERTEX_FLOATS = 8; // position.xyz, normal.xyz, uv.xy
const VERTEX_STRIDE = VERTEX_FLOATS * 4;
const MAX_SCRAPS = 22;
const TABLE_CONTACT_Y = TABLE_Y + 0.008;
const RETIRE_SECONDS = 0.35;
const QUICK_PATCH_COUNT = 6;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = [0, 1, 0];

const PEEL_INDICES = (() => {
  const indices = new Uint16Array(LENGTH_SEGMENTS * CROSS_SEGMENTS * 6);
  let k = 0;
  for (let j = 0; j < LENGTH_SEGMENTS; j++) {
    for (let i = 0; i < CROSS_SEGMENTS; i++) {
      const a = j * COLS + i;
      const b = a + 1;
      const d = a + COLS;
      const c = d + 1;
      indices[k++] = a;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = a;
      indices[k++] = d;
      indices[k++] = c;
    }
  }
  return indices;
})();

const PEEL_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUV;

uniform mat4 uModel;
uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vLocalPos;
out vec2 vUV;

void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorldPos = world.xyz;
  vNormal = mat3(uModel) * aNormal;
  vLocalPos = aPosition;
  vUV = aUV;
  gl_Position = uViewProj * world;
}
`;

const PEEL_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vLocalPos;
in vec2 vUV;

uniform vec3 uCamera;
uniform vec3 uSunDir;
uniform vec3 uSkinDark;
uniform vec3 uSkinLight;
uniform vec3 uSkinInner;
uniform vec3 uFleshBase;
uniform mat3 uLocalToWorld;
uniform float uTime;
uniform float uSeed;
uniform float uChar;
uniform float uOpacity;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  mat2 turn = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amplitude * noise2(p);
    p = turn * p * 2.03 + 17.17;
    amplitude *= 0.5;
  }
  return value;
}

float hash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

// Cubic value noise with its exact analytical gradient.  The gradient lets
// the skin wrinkle in object space without screen-space derivative artifacts.
vec4 noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec3 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float x00 = mix(n000, n100, u.x);
  float x10 = mix(n010, n110, u.x);
  float x01 = mix(n001, n101, u.x);
  float x11 = mix(n011, n111, u.x);
  float y0 = mix(x00, x10, u.y);
  float y1 = mix(x01, x11, u.y);
  float value = mix(y0, y1, u.z);

  vec3 gradient;
  gradient.x = du.x * mix(
    mix(n100 - n000, n110 - n010, u.y),
    mix(n101 - n001, n111 - n011, u.y),
    u.z
  );
  gradient.y = du.y * mix(x10 - x00, x11 - x01, u.z);
  gradient.z = du.z * (y1 - y0);
  return vec4(value, gradient);
}

vec4 fbm3(vec3 p) {
  vec4 sum = vec4(0.0);
  float amplitude = 0.55;
  mat3 turn = mat3(
    0.00, 0.80, 0.60,
    -0.80, 0.36, 0.48,
    -0.60, -0.48, 0.64
  );
  for (int i = 0; i < 3; i++) {
    vec4 n = noise3(p);
    sum += vec4(n.x, n.yzw) * amplitude;
    p = turn * p * 2.02 + vec3(17.1, 9.2, 23.7);
    amplitude *= 0.5;
  }
  return sum;
}

vec3 bumpNormal(vec3 surfNorm, vec3 gradient, float strength) {
  vec3 slope = gradient - surfNorm * dot(gradient, surfNorm);
  vec3 bumped = surfNorm - slope * strength;
  return length(bumped) > 1e-6 ? normalize(bumped) : surfNorm;
}

vec3 acesFilm(vec3 color) {
  return clamp((color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  // The carrier grid is already a tapered petal.  This second, slightly
  // inset contour tears the sides and rounded tips into an irregular skin
  // flake, so no straight quad edge can ever become visible.
  float seed = uSeed * 0.173;
  float along = clamp(vUV.y, 0.0, 1.0);
  float across = vUV.x * 2.0 - 1.0;
  float taper = pow(max(sin(along * 3.14159265), 0.0), 0.38);
  float sideBroad = fbm(vec2(along * 16.0, seed * 1.31 + 4.0));
  float sideFine = noise2(vec2(along * 57.0, seed * 2.17 + 9.0));
  float notch = smoothstep(0.56, 0.84, fbm(vec2(along * 33.0, seed * 0.73 + 17.0)));
  float tipNoise = fbm(vec2(across * 9.0 + seed * 0.37, seed * 1.91 + 31.0));
  float tipFray = smoothstep(0.54, 0.82, tipNoise) * pow(abs(along - 0.5) * 2.0, 7.0);
  float centerShift = (0.055 * sin(along * 8.0 + seed) + (sideBroad - 0.5) * 0.13) * taper;
  float envelope = taper * (0.90 + sideBroad * 0.14 + sideFine * 0.035) * (1.0 - tipFray * 0.42);
  float tear = (notch * 0.10 + (sideFine - 0.5) * 0.045) * smoothstep(0.03, 0.22, taper);
  float tornDistance = envelope - abs(across - centerShift) - tear;
  if (tornDistance <= 0.0) discard;

  float tornProximity = 1.0 - smoothstep(0.0, 0.105, tornDistance);
  vec3 N = normalize(vNormal);
  bool outerFace = gl_FrontFacing;
  if (!outerFace) N = -N;

  vec2 uv = vUV;
  vec3 seedOffset = vec3(seed * 1.70, seed * 0.83, seed * 2.13);
  vec4 skinField = fbm3(vLocalPos * vec3(16.0, 25.0, 19.0) + seedOffset);
  float roast = skinField.x;
  float grain = noise3(vLocalPos * vec3(42.0, 68.0, 36.0) + seedOffset * 2.7).x;
  float fine = noise3(vLocalPos * vec3(125.0, 180.0, 110.0) + seedOffset * 5.1).x;

  vec3 base;
  float roughness;
  if (outerFace) {
    vec4 wrinkleField = fbm3(vLocalPos * vec3(11.0, 34.0, 14.0) + seedOffset * 0.61 + 13.0);
    float wrinkleWave = 0.5 + 0.5 * sin(uv.y * 112.0 + wrinkleField.x * 13.0 + roast * 5.0);
    float wrinkle = smoothstep(0.30, 0.92, wrinkleWave) * (0.55 + wrinkleField.x * 0.45);
    float blister = smoothstep(0.62, 0.82, noise3(vLocalPos * vec3(24.0, 42.0, 20.0) + seedOffset * 3.7).x);
    float tone = smoothstep(0.16, 0.84, roast * 0.72 + grain * 0.28);

    // Deep chestnut/russet rather than paper-grey: even the light roast tones
    // stay below the variety's naturally bright skinLight value.
    base = mix(uSkinDark * 0.52, uSkinLight * 0.74, tone);
    base *= vec3(1.0, 0.95, 0.89);
    float charMask = smoothstep(0.55, 0.83, roast + uChar * 0.22 + grain * 0.06);
    base = mix(base, uSkinDark * 0.24, charMask * 0.72);
    float tipChar = smoothstep(0.70, 0.98, uv.y) * smoothstep(0.44, 0.76, roast + uChar * 0.25);
    base = mix(base, uSkinDark * 0.20, tipChar * 0.58);
    base *= 1.0 - wrinkle * 0.16;
    base += uSkinInner * blister * 0.018;

    float lenticels = smoothstep(0.84, 0.97, noise3(vLocalPos * vec3(155.0, 225.0, 130.0) + seedOffset).x);
    base *= 1.0 - lenticels * 0.30;
    N = bumpNormal(N, uLocalToWorld * wrinkleField.yzw, 0.20);
    roughness = 0.88;
  } else {
    vec4 fiberField = fbm3(vLocalPos * vec3(30.0, 58.0, 26.0) + seedOffset * 1.3 + 7.0);
    float fiber = fiberField.x;
    float moist = smoothstep(0.28, 0.76, fiber * 0.72 + grain * 0.28);
    float veinField = noise3(vLocalPos * vec3(13.0, 27.0, 18.0) + seedOffset * 2.9).x;
    float veinLine = 1.0 - smoothstep(0.025, 0.105, abs(sin(uv.x * 29.0 + veinField * 7.0 + uv.y * 4.0)));
    float veins = veinLine * smoothstep(0.36, 0.72, fiber);

    // Toasted golden honey/caramel membrane, never surgical-tape white.
    vec3 honey = mix(uSkinInner, uFleshBase, 0.35);
    base = mix(honey * vec3(0.46, 0.32, 0.18), honey * vec3(0.78, 0.62, 0.40), moist);
    base = mix(base, honey * vec3(1.10, 0.94, 0.62), veins * 0.20);
    base += honey * fine * 0.018;
    N = bumpNormal(N, uLocalToWorld * fiberField.yzw, 0.065);
    roughness = 0.52;
  }

  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamera - vWorldPos);
  vec3 H = normalize(L + V);
  float ndl = max(dot(N, L), 0.0);
  float fill = max(dot(N, normalize(vec3(0.32, 0.62, 0.84))), 0.0) * 0.13;
  float specPower = mix(18.0, 42.0, 1.0 - roughness);
  float spec = pow(max(dot(N, H), 0.0), specPower) * mix(0.035, 0.10, 1.0 - roughness);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.15;
  float ao = mix(0.74, 1.0, smoothstep(0.0, 0.045, tornDistance));

  vec3 color = base * (0.38 + ndl * 0.64 + fill) * ao;
  color += vec3(1.0, 0.66, 0.32) * spec * (0.35 + ndl);
  color += base * rim;

  // Warm transmitted light is strongest where the skin has torn thin.
  float backLight = pow(max(dot(-N, L), 0.0), 1.35);
  float transmission = (0.04 + tornProximity * 0.62) * (0.28 + backLight * 0.72);
  vec3 transmittedAmber = mix(uSkinInner, vec3(1.0, 0.47, 0.12), 0.42);
  color += transmittedAmber * transmission * (outerFace ? 0.16 : 0.28);
  if (!outerFace) color += uSkinInner * backLight * 0.05;

  color *= 0.985 + 0.015 * sin(uTime * 0.7 + uSeed);
  color = acesFilm(color * 1.05);
  fragColor = vec4(color, uOpacity);
}
`;

function finiteVec(value, fallback = [0, 0, 0]) {
  let out;
  if (Array.isArray(value) || ArrayBuffer.isView(value)) {
    out = [value[0], value[1], value[2]];
  } else if (value && typeof value === 'object') {
    out = [value.x, value.y, value.z];
  }
  if (!out || !out.every(Number.isFinite)) return [...fallback];
  return out;
}

function finiteQuat(value, fallback = [0, 0, 0, 1]) {
  const out = Array.isArray(value) || ArrayBuffer.isView(value)
    ? [value[0], value[1], value[2], value[3]]
    : null;
  if (!out || !out.every(Number.isFinite)) return [...fallback];
  const length = Math.hypot(out[0], out[1], out[2], out[3]);
  if (!(length > 1e-8)) return [...fallback];
  return out.map((component) => component / length);
}

function safeNorm(value, fallback = [0, 1, 0]) {
  const a = finiteVec(value, fallback);
  const length = Math.hypot(a[0], a[1], a[2]);
  if (!(length > 1e-8) || !Number.isFinite(length)) return finiteVec(fallback, [0, 1, 0]);
  return [a[0] / length, a[1] / length, a[2] / length];
}

function safeCross(a, b, fallback = [0, 1, 0]) {
  return safeNorm(v3.cross(finiteVec(a), finiteVec(b)), fallback);
}

function distance(a, b) {
  const d = v3.sub(finiteVec(a), finiteVec(b));
  return Math.hypot(d[0], d[1], d[2]);
}

function clampVelocity(value, maxSpeed) {
  const a = finiteVec(value);
  const speed = Math.hypot(a[0], a[1], a[2]);
  if (speed <= maxSpeed) return a;
  const scale = maxSpeed / speed;
  return [a[0] * scale, a[1] * scale, a[2] * scale];
}

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function noise1(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash01(i + seed * 19.19), hash01(i + 1 + seed * 19.19), u);
}

function rotationOrIdentity(rotMat) {
  if (
    rotMat &&
    rotMat.length === 16 &&
    Array.from(rotMat).every(Number.isFinite) &&
    Math.hypot(rotMat[0], rotMat[1], rotMat[2]) > 0.5 &&
    Math.hypot(rotMat[4], rotMat[5], rotMat[6]) > 0.5 &&
    Math.hypot(rotMat[8], rotMat[9], rotMat[10]) > 0.5
  ) {
    return rotMat;
  }
  return m4.identity();
}

function localToWorld(rotMat, p) {
  return m4.transformPoint(rotationOrIdentity(rotMat), finiteVec(p));
}

function worldToLocal(rotMat, p) {
  const m = rotationOrIdentity(rotMat);
  const rel = v3.sub(finiteVec(p), [m[12], m[13], m[14]]);
  return m4.transformDir(m4.transpose3x3(m), rel);
}

function dirToWorld(rotMat, d) {
  return m4.transformDir(rotationOrIdentity(rotMat), safeNorm(d));
}

function dirToLocal(rotMat, d) {
  return m4.transformDir(m4.transpose3x3(rotationOrIdentity(rotMat)), safeNorm(d));
}

function varietyFor(model, explicitIdx) {
  const raw = explicitIdx ?? model?.varietyIdx ?? 0;
  const idx = clamp(Math.floor(Number.isFinite(raw) ? raw : 0), 0, VARIETIES.length - 1);
  return { idx, variety: VARIETIES[idx] };
}

function modelPercent(model) {
  if (!model) return 0;
  if (typeof model.getPeeledPercent === 'function') {
    const value = model.getPeeledPercent();
    if (Number.isFinite(value)) return value;
  }
  return Number.isFinite(model.peeledPercent) ? model.peeledPercent : 0;
}

function markRegion(sys, model, gl, center, radius, seed = 0) {
  if (!model) return 0;
  const before = modelPercent(model);
  const res = markPeeledRegion(model, gl, finiteVec(center), Math.max(0.015, radius), seed);
  if (res && Number.isFinite(res.areaPct)) return Math.max(0, res.areaPct);
  const after = modelPercent(model);
  return Math.max(0, after - before);
}

function markLivePath(sys, model, gl, from, to, radius, seed) {
  if (!model) return 0;
  const a = finiteVec(from);
  const b = finiteVec(to);
  const span = distance(a, b);
  if (span < 0.001) return 0;
  if (span < radius * 0.32) return markRegion(sys, model, gl, b, radius * 0.82, seed);

  let peeledDelta = 0;
  if (typeof markPeeledStroke === 'function') {
    const before = modelPercent(model);
    const steps = clamp(Math.ceil(span / Math.max(0.032, radius * 0.52)), 2, 24);
    const points = [];
    for (let i = 0; i <= steps; i++) {
      points.push(v3.lerp(a, b, i / steps));
    }
    const res = markPeeledStroke(model, gl, points, radius * 1.65);
    if (res && Number.isFinite(res.areaPct)) {
      peeledDelta += Math.max(0, res.areaPct);
    } else {
      peeledDelta += Math.max(0, modelPercent(model) - before);
    }
  }

  // A final organic dab keeps the moving tear front ragged and in sync with the ribbon.
  peeledDelta += markRegion(sys, model, gl, b, radius * 0.82, seed);
  return peeledDelta;
}

function localSkinMetrics(model, localPos, radius = 0.24) {
  if (!model || !localPos) {
    return { unpeeledCount: 1, totalCount: 1, coverage: 1, areaPct: 1, span: radius };
  }
  if (typeof measureLocalSkin === 'function' && model.peelMask) {
    return measureLocalSkin(model, localPos, radius);
  }
  return { unpeeledCount: 1, totalCount: 1, coverage: 1, areaPct: 1, span: radius };
}

function buildGridGeometry(samplePoint) {
  const positions = new Float32Array(VERTEX_COUNT * 3);
  const normals = new Float32Array(VERTEX_COUNT * 3);
  const data = new Float32Array(VERTEX_COUNT * VERTEX_FLOATS);

  for (let j = 0; j < ROWS; j++) {
    const v = j / LENGTH_SEGMENTS;
    for (let i = 0; i < COLS; i++) {
      const u = i / CROSS_SEGMENTS;
      const p = finiteVec(samplePoint(v, u, i, j));
      const offset = (j * COLS + i) * 3;
      positions[offset] = p[0];
      positions[offset + 1] = p[1];
      positions[offset + 2] = p[2];
    }
  }

  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const index = j * COLS + i;
      const left = j * COLS + Math.max(0, i - 1);
      const right = j * COLS + Math.min(COLS - 1, i + 1);
      const down = Math.max(0, j - 1) * COLS + i;
      const up = Math.min(ROWS - 1, j + 1) * COLS + i;
      const du = v3.sub(
        [positions[right * 3], positions[right * 3 + 1], positions[right * 3 + 2]],
        [positions[left * 3], positions[left * 3 + 1], positions[left * 3 + 2]],
      );
      const dv = v3.sub(
        [positions[up * 3], positions[up * 3 + 1], positions[up * 3 + 2]],
        [positions[down * 3], positions[down * 3 + 1], positions[down * 3 + 2]],
      );
      const n = safeNorm(v3.cross(dv, du), [0, 1, 0]);
      normals[index * 3] = n[0];
      normals[index * 3 + 1] = n[1];
      normals[index * 3 + 2] = n[2];

      const out = index * VERTEX_FLOATS;
      data[out] = positions[index * 3];
      data[out + 1] = positions[index * 3 + 1];
      data[out + 2] = positions[index * 3 + 2];
      data[out + 3] = n[0];
      data[out + 4] = n[1];
      data[out + 5] = n[2];
      data[out + 6] = i / CROSS_SEGMENTS;
      data[out + 7] = j / LENGTH_SEGMENTS;
    }
  }

  return {
    data,
    positions,
    normals,
    indices: PEEL_INDICES,
    count: PEEL_INDICES.length,
  };
}

function flakeTaper(u) {
  return Math.pow(Math.max(0, Math.sin(Math.PI * clamp(u, 0, 1))), 0.38);
}

function raggedHalfWidth(u, width, seed, side) {
  const taper = flakeTaper(u);
  const n = noise1(u * 18.0, seed + side * 7.3) * 0.64 + noise1(u * 47.0, seed + side * 13.1) * 0.36;
  const tooth = (noise1(u * 83.0, seed + side * 31.7) - 0.5) * 0.16;
  const ragged = clamp(0.90 + n * 0.16 + tooth, 0.72, 1.08);
  // Both ends close to a tiny torn point instead of retaining the carrier
  // grid's straight 90-degree tape edge.  The shader tears inside this mesh.
  return clamp(width * 0.5 * taper * ragged + 0.0022 * (1 - taper), 0.0012, width * 0.58);
}

function rotateAroundAxis(vector, axis, angle) {
  const v = finiteVec(vector);
  const a = safeNorm(axis, UP);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const cross = v3.cross(a, v);
  const dot = v3.dot(a, v);
  return [
    v[0] * c + cross[0] * s + a[0] * dot * (1 - c),
    v[1] * c + cross[1] * s + a[1] * dot * (1 - c),
    v[2] * c + cross[2] * s + a[2] * dot * (1 - c),
  ];
}

function liveFrame(active, u) {
  const anchor = active.anchor;
  const normal = safeNorm(active.normal, safeNorm(anchor, UP));
  const direction = safeNorm(active.pullDirection, active.tangent);
  const tangent0 = safeNorm(
    v3.sub(direction, v3.scale(normal, v3.dot(direction, normal))),
    active.tangent,
  );
  const side0 = safeCross(tangent0, normal, safeCross(normal, UP, [1, 0, 0]));

  const span = distance(anchor, active.targetLocal);
  const minTip = Math.max(0.035, active.length * 0.72);
  const maxTip = Math.max(minTip, active.length * 1.05);
  const tipDistance = clamp(span, minTip, maxTip);
  const liftScale = clamp(active.length / 0.36, 0.32, 1.05);
  const curlBack = active.length * (0.14 + active.tension * 0.07);
  const targetNormal = safeNorm(active.targetNormal, normal);
  const sideCurl = active.curlSign * (0.022 + active.tension * 0.022) * liftScale;

  const p0 = anchor;
  const p1 = v3.add(anchor, v3.add(v3.scale(tangent0, active.length * 0.34), v3.scale(normal, 0.006 * liftScale)));
  const p2 = v3.add(
    anchor,
    v3.add(
      v3.scale(direction, tipDistance + curlBack),
      v3.add(
        v3.scale(normal, (0.038 + active.tension * 0.042) * liftScale),
        v3.scale(side0, sideCurl * 0.65),
      ),
    ),
  );
  const p3 = v3.add(
    anchor,
    v3.add(
      v3.scale(direction, tipDistance),
      v3.add(
        v3.scale(targetNormal, (0.020 + active.tension * 0.028) * liftScale),
        v3.scale(side0, sideCurl),
      ),
    ),
  );

  const inv = 1 - u;
  const center = v3.add(
    v3.add(v3.scale(p0, inv * inv * inv), v3.scale(p1, 3 * inv * inv * u)),
    v3.add(
      v3.scale(p2, 3 * inv * u * u),
      v3.scale(p3, u * u * u),
    ),
  );
  const derivative = v3.add(
    v3.add(
      v3.scale(v3.sub(p1, p0), 3 * inv * inv),
      v3.scale(v3.sub(p2, p1), 6 * inv * u),
    ),
    v3.scale(v3.sub(p3, p2), 3 * u * u),
  );
  const tangent = safeNorm(derivative, tangent0);
  let frameNormal = safeNorm(
    v3.sub(normal, v3.scale(tangent, v3.dot(normal, tangent))),
    safeCross(tangent, side0, normal),
  );
  let side = safeCross(tangent, frameNormal, side0);
  frameNormal = safeCross(side, tangent, normal);

  const twist = active.curlSign * (0.18 * u + 0.32 * u * u) + 0.05 * Math.sin(u * 8.0 + active.seed) * u;
  side = safeNorm(rotateAroundAxis(side, tangent, twist), side0);
  frameNormal = safeCross(side, tangent, normal);
  return { center, tangent, normal: frameNormal, side };
}

function buildLiveGeometry(active) {
  return buildGridGeometry((u, v, i, j) => {
    const frame = liveFrame(active, u);
    const leftWidth = raggedHalfWidth(u, active.width, active.seed, -1);
    const rightWidth = raggedHalfWidth(u, active.width, active.seed, 1);
    const halfWidth = v < 0 ? leftWidth : rightWidth;
    const lateral = v * 2 * halfWidth;
    const cup = (v * v - 0.055) * active.width * (0.58 + active.tension * 0.20);
    const edgeRoll = 0.010 * active.width * Math.sin(u * 9.0 + v * 3.0 + active.seed) * v;
    const wrinkle = 0.0035 * Math.sin(u * 37.0 + v * 10.0 + active.seed) * (0.35 + Math.abs(v));
    const endTearScale = clamp(active.length / 0.38, 0.25, 1.0);
    const endTear = (hash01(active.seed * 11.7 + i * 17.3) - 0.5) * 0.036 * endTearScale * Math.pow(Math.abs(u - 0.5) * 2, 10);
    return v3.add(
      frame.center,
      v3.add(
        v3.scale(frame.side, lateral),
        v3.add(v3.scale(frame.normal, cup + edgeRoll + wrinkle), v3.scale(frame.tangent, endTear)),
      ),
    );
  });
}

function buildScrapGeometry(length, width, seed, curl = 1) {
  const sizeScale = clamp(length / 0.42, 0.26, 1.15);
  return buildGridGeometry((u, v, i, j) => {
    const x = (u - 0.5) * length;
    const bend = (hash01(seed * 2.3) - 0.5) * 0.10 * sizeScale;
    const cy = curl * sizeScale * (0.018 + 0.155 * u * u + 0.040 * Math.sin(u * Math.PI));
    const cz = bend * Math.sin(u * Math.PI) + 0.045 * sizeScale * Math.sin(u * Math.PI * 2.0 + seed) * u;
    const center = [x, cy, cz];
    const tangent = safeNorm(
      [
        length,
        curl * sizeScale * (0.31 * u + 0.040 * Math.PI * Math.cos(u * Math.PI)),
        bend * Math.PI * Math.cos(u * Math.PI)
          + 0.045 * sizeScale * (Math.PI * 2.0 * Math.cos(u * Math.PI * 2.0 + seed) * u + Math.sin(u * Math.PI * 2.0 + seed)),
      ],
      [1, 0, 0],
    );
    const normalBase = safeNorm(
      [0.060 * Math.sin(u * 5.0 + seed), 1, 0.060 * Math.cos(u * 4.0 + seed)],
      UP,
    );
    let side = safeCross(tangent, normalBase, [0, 0, 1]);
    let normal = safeCross(side, tangent, UP);
    const twist = (0.26 * Math.sin(u * Math.PI * 1.35 + seed) + 0.10 * u) * clamp(sizeScale, 0.45, 1.0);
    side = safeNorm(rotateAroundAxis(side, tangent, twist), [0, 0, 1]);
    normal = safeCross(side, tangent, UP);

    const leftWidth = raggedHalfWidth(u, width, seed, -1);
    const rightWidth = raggedHalfWidth(u, width, seed, 1);
    const lateral = v * 2 * (v < 0 ? leftWidth : rightWidth);
    const cup = (v * v - 0.055) * width * (0.55 + curl * 0.17);
    const edgeRoll = 0.012 * width * Math.sin(u * 8.0 + v * 4.0 + seed) * v;
    const wrinkle = 0.0032 * sizeScale * Math.sin(u * 41.0 + v * 9.0 + seed * 1.7) * (0.3 + Math.abs(v));
    const endTear = (hash01(seed * 7.9 + i * 13.1) - 0.5) * 0.040 * sizeScale * Math.pow(Math.abs(u - 0.5) * 2, 10);
    return v3.add(
      center,
      v3.add(
        v3.scale(side, lateral),
        v3.add(v3.scale(normal, cup + edgeRoll + wrinkle), v3.scale(tangent, endTear)),
      ),
    );
  });
}

function worldBodyGeometry(geometry, rotMat) {
  const positions = new Float32Array(geometry.positions.length);
  const normals = new Float32Array(geometry.normals.length);
  const data = new Float32Array(geometry.data.length);
  const m = rotationOrIdentity(rotMat);
  let cx = 0;
  let cy = 0;
  let cz = 0;

  for (let i = 0; i < VERTEX_COUNT; i++) {
    const p = m4.transformPoint(m, [
      geometry.positions[i * 3],
      geometry.positions[i * 3 + 1],
      geometry.positions[i * 3 + 2],
    ]);
    positions[i * 3] = p[0];
    positions[i * 3 + 1] = p[1];
    positions[i * 3 + 2] = p[2];
    cx += p[0];
    cy += p[1];
    cz += p[2];
  }
  cx /= VERTEX_COUNT;
  cy /= VERTEX_COUNT;
  cz /= VERTEX_COUNT;

  let radius = 0.14;
  for (let i = 0; i < VERTEX_COUNT; i++) {
    positions[i * 3] -= cx;
    positions[i * 3 + 1] -= cy;
    positions[i * 3 + 2] -= cz;
    const n = m4.transformDir(m, [
      geometry.normals[i * 3],
      geometry.normals[i * 3 + 1],
      geometry.normals[i * 3 + 2],
    ]);
    normals[i * 3] = n[0];
    normals[i * 3 + 1] = n[1];
    normals[i * 3 + 2] = n[2];
    radius = Math.max(radius, Math.hypot(positions[i * 3], positions[i * 3 + 2]) * 1.05);

    const src = i * VERTEX_FLOATS;
    const out = i * VERTEX_FLOATS;
    data[out] = positions[i * 3];
    data[out + 1] = positions[i * 3 + 1];
    data[out + 2] = positions[i * 3 + 2];
    data[out + 3] = n[0];
    data[out + 4] = n[1];
    data[out + 5] = n[2];
    data[out + 6] = geometry.data[src + 6];
    data[out + 7] = geometry.data[src + 7];
  }

  return {
    geometry: { data, positions, normals, indices: PEEL_INDICES, count: PEEL_INDICES.length },
    center: [cx, cy, cz],
    radius,
  };
}

function registerScrap(sys, scrap) {
  scrap.fade = 1;
  scrap.retiring = false;
  scrap.retireTime = 0;
  scrap.justLanded = false;
  scrap.hasLanded = false;
  scrap.contact = false;
  scrap.contactTime = 0;
  scrap.asleep = false;
  scrap.restQuat = null;
  scrap.quat = finiteQuat(scrap.quat);
  if (!Number.isFinite(scrap.scatterAngle)) {
    scrap.scatterAngle = Math.atan2(scrap.pos?.[2] || 0, scrap.pos?.[0] || 0);
  }
  if (!Number.isFinite(scrap.shadowRadius)) {
    const length = Number.isFinite(scrap.length) ? scrap.length : (scrap.radius || 0.2) * 2;
    const width = Number.isFinite(scrap.width) ? scrap.width : (scrap.radius || 0.2);
    scrap.shadowRadius = clamp(Math.hypot(length, width) * 0.30, 0.032, 0.28);
  }
  sys.scraps.push(scrap);

  let living = sys.scraps.filter((item) => !item.retiring);
  while (living.length > MAX_SCRAPS) {
    const oldest = living.shift();
    oldest.retiring = true;
    oldest.retireTime = 0;
  }
  return scrap;
}

function detachActiveStrip(sys, flickVelWorld, rotMat, options = {}) {
  const active = sys.active;
  if (!active) return null;

  // Never drop a phantom scrap when almost no actual skin was peeled.
  if (Number.isFinite(active.peeledArea) && active.peeledArea < 0.008) {
    sys.active = null;
    return null;
  }

  // Ensure detached scrap matches the real compact area that was peeled.
  const areaScale = Number.isFinite(active.peeledArea)
    ? clamp(Math.sqrt(active.peeledArea / 1.85), 0.24, 1.0)
    : 1.0;
  const finalLength = clamp(active.length, 0.065, Math.max(0.085, active.maxLen * clamp(areaScale * 1.25, 0.28, 1.0)));
  const finalWidth = clamp(active.width, 0.055, Math.max(0.065, (active.baseWidth || active.width) * clamp(areaScale * 1.15, 0.28, 1.0)));
  if (Math.abs(finalLength - active.length) > 0.015 || Math.abs(finalWidth - active.width) > 0.012) {
    active.length = finalLength;
    active.width = finalWidth;
    active.geometry = buildLiveGeometry(active);
  }

  const body = worldBodyGeometry(active.geometry, rotMat);
  const variety = varietyFor(null, active.varietyIdx);
  const speedScale = options.auto ? 1.15 : 1.4;
  let velocity = clampVelocity(v3.scale(finiteVec(flickVelWorld), speedScale), options.auto ? 5.8 : 6.8);
  const flickSpeed = Math.hypot(velocity[0], velocity[1], velocity[2]);
  if (flickSpeed < 0.12) {
    velocity = v3.add(velocity, v3.scale(safeNorm(active.lastDirectionWorld, [0.4, 0.2, 0.8]), 0.42));
  }
  velocity[1] += options.auto ? 0.38 : 0.62;

  const rng = sys.rng;
  const scatterSerial = Number.isFinite(sys.scatterSerial) ? sys.scatterSerial : 0;
  sys.scatterSerial = scatterSerial + 1;
  const scatterAngle = Math.atan2(body.center[2], body.center[0]) + scatterSerial * GOLDEN_ANGLE;
  const scatterDir = [Math.cos(scatterAngle), 0, Math.sin(scatterAngle)];
  velocity = v3.add(velocity, v3.scale(scatterDir, 0.24 + rng() * 0.22));
  const spin = [
    (rng() - 0.5) * 7.5 + velocity[2] * 0.75,
    (rng() - 0.5) * 5.5,
    (rng() - 0.5) * 7.5 - velocity[0] * 0.75,
  ];
  const spinSpeed = Math.hypot(spin[0], spin[1], spin[2]);
  if (spinSpeed > 11) {
    const s = 11 / spinSpeed;
    spin[0] *= s;
    spin[1] *= s;
    spin[2] *= s;
  }

  const scrap = registerScrap(sys, {
    geometry: body.geometry,
    pos: body.center,
    vel: velocity,
    quat: [0, 0, 0, 1],
    angular: spin,
    radius: body.radius,
    length: finalLength,
    width: finalWidth,
    seed: active.seed,
    scatterAngle,
    varietyIdx: variety.idx,
  });
  sys.active = null;
  return scrap;
}

function beginPeel(sys, hitInfo, potatoModel, rotMat) {
  if (!sys) return false;
  if (sys.active) detachActiveStrip(sys, [0, 0, 0], rotMat, { auto: true });

  const localPos = hitInfo?.localPos
    ? finiteVec(hitInfo.localPos)
    : hitInfo?.worldPos
      ? worldToLocal(rotMat, hitInfo.worldPos)
      : null;
  if (!localPos || Math.hypot(localPos[0], localPos[1], localPos[2]) > 8) return false;

  const skin = localSkinMetrics(potatoModel, localPos, 0.24);
  if (skin.unpeeledCount === 0) return false;

  let localNormal = hitInfo?.localNormal
    ? safeNorm(hitInfo.localNormal, safeNorm(localPos, UP))
    : hitInfo?.worldNormal
      ? dirToLocal(rotMat, hitInfo.worldNormal)
      : safeNorm(localPos, UP);
  localNormal = safeNorm(localNormal, safeNorm(localPos, UP));

  const rng = sys.rng;
  const { idx } = varietyFor(potatoModel);
  const coverageScale = clamp(Math.sqrt(skin.coverage) * 1.12, 0.26, 1.0);
  const spanScale = skin.span > 0 ? clamp((skin.span * 2.0) / 0.26, 0.26, 1.0) : 1.0;
  const patchScale = Math.min(coverageScale, Math.max(spanScale, 0.26));

  const fullBaseWidth = 0.21 + rng() * 0.09;
  const baseWidth = clamp(fullBaseWidth * patchScale, 0.062, 0.30);
  // Keep erase brush forgiving enough to cleanly pick up tiny leftover skin specks,
  // while the visible ribbon/scrap dimensions scale strictly with actual peeledArea.
  const brushWidth = clamp(fullBaseWidth * lerp(0.76, 1.0, patchScale), 0.16, 0.30);
  // Crisp, snappy strip length: long enough to peel smoothly across the potato,
  // short enough to pop off cleanly without ever feeling gummy or sticky.
  const maxLen = clamp((0.54 + rng() * 0.20) * lerp(0.26, 1.0, patchScale), 0.14, 0.76);
  const startLength = clamp(0.055 * lerp(0.75, 1.35, patchScale), 0.042, 0.085);
  const startWidth = clamp(baseWidth * 0.72, 0.055, baseWidth);
  const seed = 1 + rng() * 900;
  const tangent = safeNorm(
    v3.cross(localNormal, Math.abs(localNormal[1]) < 0.85 ? UP : [0, 0, 1]),
    [1, 0, 0],
  );
  const anchor = v3.add(localPos, v3.scale(localNormal, 0.006));
  const initialDelta = markRegion(sys, potatoModel, glFromModel(potatoModel), localPos, brushWidth * 0.50, seed);
  if (potatoModel?.peelMask && initialDelta <= 0 && skin.unpeeledCount === 0) return false;

  const active = {
    anchor,
    normal: localNormal,
    targetLocal: [...localPos],
    targetNormal: [...localNormal],
    pullDirection: [...tangent],
    tangent,
    lastDirectionWorld: dirToWorld(rotMat, tangent),
    lastSurfaceLocal: [...localPos],
    lastTargetWorld: hitInfo?.worldPos ? finiteVec(hitInfo.worldPos) : localToWorld(rotMat, localPos),
    width: startWidth,
    baseWidth,
    brushWidth,
    patchScale,
    maxLen,
    length: startLength,
    targetLength: startLength,
    pathTravel: 0,
    skinTravel: 0,
    dryTravel: 0,
    peeledArea: Math.max(initialDelta, potatoModel?.peelMask ? 0 : 0.4),
    tension: 0,
    speed: 0,
    velocityWorld: [0, 0, 0],
    seed,
    curlSign: rng() < 0.5 ? -1 : 1,
    varietyIdx: idx,
  };
  active.geometry = buildLiveGeometry(active);
  sys.active = active;
  return true;
}

function glFromModel(model) {
  return model?.gl || model?._gl || null;
}

function hitLocalData(hitOrWorldPoint, rotMat) {
  if (!hitOrWorldPoint) return null;
  if (Array.isArray(hitOrWorldPoint) || ArrayBuffer.isView(hitOrWorldPoint)) {
    const world = finiteVec(hitOrWorldPoint);
    const local = worldToLocal(rotMat, world);
    return { isHit: false, world, local, normal: safeNorm(local, UP) };
  }
  if (hitOrWorldPoint.localPos || hitOrWorldPoint.worldPos) {
    const local = hitOrWorldPoint.localPos
      ? finiteVec(hitOrWorldPoint.localPos)
      : worldToLocal(rotMat, hitOrWorldPoint.worldPos);
    const world = hitOrWorldPoint.worldPos
      ? finiteVec(hitOrWorldPoint.worldPos)
      : localToWorld(rotMat, local);
    const normal = hitOrWorldPoint.localNormal
      ? safeNorm(hitOrWorldPoint.localNormal, safeNorm(local, UP))
      : hitOrWorldPoint.worldNormal
        ? dirToLocal(rotMat, hitOrWorldPoint.worldNormal)
        : safeNorm(local, UP);
    return { isHit: true, world, local, normal, hit: hitOrWorldPoint };
  }
  if (hitOrWorldPoint.point) {
    const world = finiteVec(hitOrWorldPoint.point);
    const local = worldToLocal(rotMat, world);
    return { isHit: false, world, local, normal: safeNorm(local, UP) };
  }
  return null;
}

function updatePeel(sys, gl, hitOrWorldPoint, pointerDeltaWorld, potatoModel, rotMat, audio) {
  const data = hitLocalData(hitOrWorldPoint, rotMat);
  let active = sys?.active;

  // Zero dead-touch: if the previous strip detached while the user kept dragging
  // (e.g. after crossing bare flesh or briefly skimming off the silhouette),
  // seamlessly grab skin again the instant the held pointer touches unpeeled skin.
  if (!active) {
    if (data?.isHit && potatoModel) {
      const canRegrab = !data.hit?.isPeeled
        || data.hit?.nearEdge === true;
      if (canRegrab && beginPeel(sys, data.hit, potatoModel, rotMat)) {
        const started = sys.active;
        return {
          active: true,
          peeledDelta: started?.peeledArea || 0,
          detached: false,
          reengaged: true,
        };
      }
    }
    audio?.stopPeelScrape?.();
    return { active: false, peeledDelta: 0, detached: false, reengaged: false };
  }

  const dt = clamp(Number.isFinite(sys.dt) ? sys.dt : 1 / 60, 1 / 240, 0.05);
  const delta = finiteVec(pointerDeltaWorld);
  const deltaLen = Math.hypot(delta[0], delta[1], delta[2]);
  let peeledDelta = 0;

  if (data) {
    active.targetLocal = data.local;
    active.targetNormal = data.normal;
    const pull = v3.sub(data.local, active.anchor);
    if (Math.hypot(pull[0], pull[1], pull[2]) > 1e-5) {
      active.pullDirection = safeNorm(pull, active.tangent);
    }

    if (data.isHit) {
      const previousSurface = active.lastSurfaceLocal;
      const traveled = distance(previousSurface, data.local);
      if (traveled < 1.15) active.pathTravel += traveled;
      active.normal = safeNorm(v3.lerp(active.normal, data.normal, 0.16), active.normal);
      peeledDelta += markLivePath(
        sys,
        potatoModel,
        gl,
        previousSurface,
        data.local,
        (active.brushWidth || active.width) * 0.48,
        active.seed,
      );
      if (peeledDelta > 0.002) {
        active.peeledArea += peeledDelta;
        active.skinTravel += Math.min(traveled, 1.15);
        active.dryTravel = 0;
      } else if (traveled < 1.15) {
        active.dryTravel += traveled;
      }
      active.lastSurfaceLocal = [...data.local];
    }
  } else if (deltaLen > 1e-6) {
    active.targetLocal = v3.add(active.targetLocal, m4.transformDir(m4.transpose3x3(rotationOrIdentity(rotMat)), delta));
    const pull = v3.sub(active.targetLocal, active.anchor);
    if (Math.hypot(pull[0], pull[1], pull[2]) > 1e-5) active.pullDirection = safeNorm(pull, active.tangent);
  }

  const targetWorld = data?.world || localToWorld(rotMat, active.targetLocal);
  const targetDelta = v3.sub(targetWorld, active.lastTargetWorld);
  const effectiveDelta = deltaLen > 1e-5 ? delta : targetDelta;
  const instantaneous = clampVelocity(v3.scale(effectiveDelta, 1 / dt), 12);
  const smoothing = 1 - Math.exp(-18 * dt);
  active.velocityWorld = v3.lerp(active.velocityWorld, instantaneous, smoothing);
  active.lastTargetWorld = targetWorld;

  const anchorWorld = localToWorld(rotMat, active.anchor);
  const worldPull = v3.sub(targetWorld, anchorWorld);
  const pullDistance = Math.hypot(worldPull[0], worldPull[1], worldPull[2]);
  if (pullDistance > 1e-5) active.lastDirectionWorld = safeNorm(worldPull, active.lastDirectionWorld);

  const surfaceDistance = distance(active.anchor, active.targetLocal);
  // Size the live peel strip strictly in proportion to REAL skin actually peeled,
  // so peeling a tiny leftover speck produces a tiny proportional chip instead of a giant slab.
  const hasRealMask = Boolean(potatoModel?.peelMask);
  const areaNorm = hasRealMask
    ? clamp(Math.sqrt(active.peeledArea / 2.2), 0.16, 1.0)
    : 1.0;
  const areaLengthCap = hasRealMask
    ? clamp(0.068 + Math.sqrt(active.peeledArea) * 0.42, 0.075, active.maxLen)
    : active.maxLen;
  const desiredWidth = hasRealMask
    ? clamp(lerp(0.060, active.baseWidth || active.width, areaNorm), 0.056, active.baseWidth || active.width)
    : active.width;
  active.width += (desiredWidth - active.width) * (1 - Math.exp(-36 * dt));

  const effectiveTravel = hasRealMask ? active.skinTravel + Math.min(active.dryTravel, 0.05) * 0.20 : active.pathTravel;
  const rawDesired = data?.isHit
    ? 0.06 + effectiveTravel * 0.96 + Math.min(surfaceDistance, areaLengthCap) * 0.38 + Math.min(deltaLen, 0.18) * 0.38
    : 0.08 + effectiveTravel * 0.78 + Math.min(pullDistance, areaLengthCap * 1.05) * 0.85;
  active.targetLength = clamp(Math.min(rawDesired, areaLengthCap), 0.055, active.maxLen);
  active.length += (active.targetLength - active.length) * (1 - Math.exp(-45 * dt));
  active.tension = clamp(
    (data?.isHit ? surfaceDistance / Math.max(0.18, areaLengthCap) : pullDistance / Math.max(0.18, areaLengthCap)) * 0.68 + deltaLen * 2.0,
    0,
    1,
  );
  active.speed = Math.hypot(active.velocityWorld[0], active.velocityWorld[1], active.velocityWorld[2]);
  if (peeledDelta > 0.001 || active.dryTravel < 0.06) {
    audio?.updatePeelScrape?.(clamp(active.speed, 0, 9), active.tension);
  } else {
    audio?.stopPeelScrape?.();
  }

  active.geometry = buildLiveGeometry(active);

  const fullLength = active.length >= active.maxLen * 0.92 && active.targetLength >= active.maxLen * 0.88;
  // Release crisply as soon as the pointer pulls off the potato silhouette (no gummy stretching),
  // while never dropping mid-swipe on the potato surface itself.
  const farFromSkin = !data?.isHit && pullDistance > Math.max(active.length * 0.85, 0.18);
  // Pop tiny finished patches off immediately once the pointer glides onto bare flesh.
  const finishedPatchOnBareFlesh = hasRealMask
    && Boolean(data?.isHit)
    && active.dryTravel > Math.max(0.075, active.width * 0.55);

  if (fullLength || farFromSkin || finishedPatchOnBareFlesh) {
    let flick = active.velocityWorld;
    if (Math.hypot(flick[0], flick[1], flick[2]) < 0.35) {
      flick = v3.add(
        v3.scale(active.lastDirectionWorld, 1.5 + active.tension * 1.6),
        [0, 0.28, 0],
      );
    }
    const scrap = detachActiveStrip(sys, flick, rotMat, { auto: true });
    audio?.stopPeelScrape?.();
    if (scrap) {
      const strength = clamp(Math.hypot(flick[0], flick[1], flick[2]) / 5.5, 0.20, 1);
      audio?.playPeelFlick?.(strength);
    }

    // Seamlessly chain the next strip if the pointer is still sliding over unpeeled skin!
    if (data?.isHit && !farFromSkin) {
      const hasMoreSkinHere = !data.hit?.isPeeled || data.hit?.nearEdge === true;
      if (hasMoreSkinHere) {
        beginPeel(sys, data.hit, potatoModel, rotMat);
      }
    }
    return { active: Boolean(sys.active), peeledDelta, detached: Boolean(scrap), reengaged: false };
  }

  return { active: true, peeledDelta, detached: false, reengaged: false };
}

function endPeel(sys, flickVelWorld, potatoModel, rotMat, audio) {
  if (!sys?.active) {
    audio?.stopPeelScrape?.();
    return false;
  }
  const velocity = finiteVec(flickVelWorld);
  const scrap = detachActiveStrip(sys, velocity, rotMat, { auto: false });
  audio?.stopPeelScrape?.();
  if (scrap) {
    const strength = clamp(Math.hypot(velocity[0], velocity[1], velocity[2]) / 5.0 + scrap.length / 5.0, 0.18, 1);
    audio?.playPeelFlick?.(strength);
    return true;
  }
  return false;
}

function surfacePatch(model, dir) {
  const direction = safeNorm(dir, UP);
  if (typeof sampleSurfacePoint === 'function') {
    try {
      const sample = sampleSurfacePoint(model, direction);
      if (sample?.localPos) {
        return {
          localPos: finiteVec(sample.localPos),
          localNormal: safeNorm(sample.localNormal, direction),
          u: Number.isFinite(sample.u) ? sample.u : null,
          v: Number.isFinite(sample.v) ? sample.v : null,
        };
      }
    } catch {
      // Fall through to the public surface sampler for lightweight test doubles.
    }
  }
  if (typeof model?.surfaceSample === 'function') {
    const u = (Math.atan2(direction[2], direction[0]) / (Math.PI * 2) + 0.5 + 1) % 1;
    const v = Math.acos(clamp(direction[1], -1, 1)) / Math.PI;
    try {
      const sample = model.surfaceSample(u, v);
      if (sample?.localPos || sample?.pos) {
        return {
          localPos: finiteVec(sample.localPos || sample.pos),
          localNormal: safeNorm(sample.localNormal || sample.normal, direction),
          u: Number.isFinite(sample.u) ? sample.u : u,
          v: Number.isFinite(sample.v) ? sample.v : v,
        };
      }
    } catch {
      // Use the ellipsoid fallback below.
    }
  }
  const elongation = model?.bounds
    ? Math.max(0.5, (model.bounds.max?.[0] ?? 1.2) - (model.bounds.min?.[0] ?? -1.2)) * 0.5
    : 1.18;
  const ry = model?.bounds
    ? Math.max(0.25, (model.bounds.max?.[1] ?? 0.6) - (model.bounds.min?.[1] ?? -0.6)) * 0.5
    : 0.60;
  const rz = model?.bounds
    ? Math.max(0.25, (model.bounds.max?.[2] ?? 0.62) - (model.bounds.min?.[2] ?? -0.62)) * 0.5
    : 0.62;
  return {
    localPos: [direction[0] * elongation, direction[1] * ry, direction[2] * rz],
    localNormal: safeNorm([direction[0] / elongation, direction[1] / ry, direction[2] / rz], direction),
    u: (Math.atan2(direction[2], direction[0]) / (Math.PI * 2) + 0.5 + 1) % 1,
    v: Math.acos(clamp(direction[1], -1, 1)) / Math.PI,
  };
}

function quickScrap(sys, patch, rotMat, index, audio, peeledAreaPct = 3.5) {
  const rng = sys.rng;
  const { idx } = varietyFor(null, sys.varietyIdx);
  const sizeScale = clamp(Math.sqrt(Math.max(0.05, peeledAreaPct) / 3.4), 0.28, 1.0);
  const length = (0.36 + rng() * 0.22) * sizeScale;
  const width = (0.22 + rng() * 0.12) * sizeScale;
  const seed = 20 + rng() * 900;
  const curl = 0.85 + rng() * 0.75;
  const geometry = buildScrapGeometry(length, width, seed, curl);
  const worldPos = localToWorld(rotMat, patch.localPos);
  const worldNormal = dirToWorld(rotMat, patch.localNormal);
  const tangent = safeNorm(v3.cross(worldNormal, Math.abs(worldNormal[1]) < 0.85 ? UP : [0, 0, 1]), [1, 0, 0]);
  const scatterSerial = Number.isFinite(sys.scatterSerial) ? sys.scatterSerial : 0;
  sys.scatterSerial = scatterSerial + 1;
  const scatterAngle = scatterSerial * GOLDEN_ANGLE + (rng() - 0.5) * 0.28;
  const scatterDir = [Math.cos(scatterAngle), 0, Math.sin(scatterAngle)];
  const stagger = index / QUICK_PATCH_COUNT;
  const velocity = v3.add(
    v3.scale(worldNormal, 0.75 + rng() * 0.75 + stagger * 0.18),
    v3.add(
      v3.scale(scatterDir, 0.65 + rng() * 0.55),
      v3.add(v3.scale(tangent, (rng() - 0.5) * 0.85), [0, 1.05 + rng() * 0.85 + stagger * 0.22, 0]),
    ),
  );
  const yaw = scatterAngle + (rng() - 0.5) * 0.45;
  const tilt = quat.fromAxisAngle([0, 0, 1], (rng() - 0.5) * 0.55);
  const orientation = quat.multiply(quat.fromAxisAngle(UP, yaw), tilt);

  let radius = 0.10;
  for (let i = 0; i < VERTEX_COUNT; i++) {
    radius = Math.max(radius, Math.hypot(geometry.positions[i * 3], geometry.positions[i * 3 + 2]) * 1.05);
  }

  const scrap = registerScrap(sys, {
    geometry,
    pos: v3.add(worldPos, v3.scale(worldNormal, 0.055)),
    vel: velocity,
    quat: orientation,
    angular: [
      (rng() - 0.5) * 8.5,
      (rng() - 0.5) * 6.5,
      (rng() - 0.5) * 8.5,
    ],
    radius,
    length,
    width,
    seed,
    scatterAngle,
    varietyIdx: idx,
  });
  audio?.playPeelFlick?.(clamp(0.34 + index * 0.075 + rng() * 0.12, 0.3, 0.85));
  return scrap;
}

function directionFromUV(u, v) {
  const theta = clamp(v, 0, 1) * Math.PI;
  const phi = u * Math.PI * 2;
  const radial = Math.sin(theta);
  return [radial * Math.cos(phi), Math.cos(theta), radial * Math.sin(phi)];
}

function surfacePatchUV(model, u, v) {
  if (typeof model?.surfaceSample === 'function') {
    try {
      const sample = model.surfaceSample(u, v);
      if (sample?.localPos || sample?.pos) {
        return {
          localPos: finiteVec(sample.localPos || sample.pos),
          localNormal: safeNorm(sample.localNormal || sample.normal, directionFromUV(u, v)),
          u,
          v,
        };
      }
    } catch {
      // Fall back to the raycast sampler for lightweight test doubles.
    }
  }
  return surfacePatch(model, directionFromUV(u, v));
}

function quickCameraLocalDirection(sys, rotMat) {
  const eye = finiteVec(sys.cameraEye, [0, 4.65 * 0.88, 4.65 * 0.46]);
  return dirToLocal(rotMat, v3.sub(eye, POTATO_CENTER));
}

function triggerQuickPeel(sys, gl, potatoModel, rotMat, audio) {
  if (!sys || !potatoModel) return 0;
  if (modelPercent(potatoModel) >= 97.5) return 0;

  const { idx } = varietyFor(potatoModel);
  sys.varietyIdx = idx;
  const glContext = gl || glFromModel(potatoModel);
  const quickStep = Number.isFinite(sys.quickPeelStep) ? sys.quickPeelStep : 0;
  sys.quickPeelStep = quickStep + 1;
  const patchRng = mulberry32(0x51ee7 + quickStep * 7919);
  const cameraDir = quickCameraLocalDirection(sys, rotMat);
  const mask = potatoModel.peelMask;
  const maskWidth = potatoModel.peelMaskWidth || 128;
  const maskHeight = potatoModel.peelMaskHeight || 96;
  const chosen = [];

  // Scan the complete equirectangular mask, including the poles and underside.
  // The first patch faces the camera; later patches keep an organic overlap
  // while sweeping away from the previous one around the sides and below.
  for (let n = 0; n < QUICK_PATCH_COUNT; n++) {
    let best = null;
    let bestScore = -Infinity;
    for (let y = 0; y < maskHeight; y++) {
      const v = (y + 0.5) / maskHeight;
      for (let x = 0; x < maskWidth; x++) {
        if (mask[y * maskWidth + x] >= 128) continue;
        const u = (x + 0.5) / maskWidth;
        const patch = surfacePatchUV(potatoModel, u, v);
        const dir = directionFromUV(u, v);
        let separation = Infinity;
        for (const previous of chosen) {
          separation = Math.min(separation, distance(previous.localPos, patch.localPos));
        }
        const cameraFacing = v3.dot(dir, cameraDir);
        const away = chosen.length ? -v3.dot(dir, chosen[chosen.length - 1].dir) : 0;
        const desiredSeparation = 0.28 + n * 0.015;
        const score = n === 0
          ? cameraFacing * 6 + dir[1] * 0.12 + patchRng() * 0.03
          : -Math.abs(separation - desiredSeparation) * 4 + away * 0.18 + cameraFacing * 0.08 + patchRng() * 0.03;
        if (score > bestScore) {
          bestScore = score;
          best = { ...patch, dir };
        }
      }
    }
    if (!best) break;
    chosen.push(best);

    const radius = quickStep === 0 ? 0.46 + patchRng() * 0.02 : 0.48 + patchRng() * 0.04;
    const peeledDelta = markRegion(sys, potatoModel, glContext, best.localPos, radius, best.u * 31 + n);
    if (peeledDelta > 0.015 || !potatoModel?.peelMask) {
      quickScrap(sys, best, rotMat, n, audio, peeledDelta > 0 ? peeledDelta : 3.5);
    }
  }

  audio?.updatePeelScrape?.(3.2, 0.78);
  return chosen.length;
}

function rotateVecByQuat(q, v) {
  const rotation = finiteQuat(q);
  const x = rotation[0];
  const y = rotation[1];
  const z = rotation[2];
  const w = rotation[3];
  const vx = v[0];
  const vy = v[1];
  const vz = v[2];
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

function quatFromTo(from, to) {
  const a = safeNorm(from, UP);
  const b = safeNorm(to, UP);
  const dot = clamp(v3.dot(a, b), -1, 1);
  if (dot > 0.999999) return quat.identity();
  if (dot < -0.999999) {
    const axis = safeNorm(v3.cross(a, Math.abs(a[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1]), [1, 0, 0]);
    return quat.fromAxisAngle(axis, Math.PI);
  }
  const cross = v3.cross(a, b);
  return quat.norm([cross[0], cross[1], cross[2], 1 + dot]);
}

function quatSlerp(a, b, t) {
  let qb = finiteQuat(b);
  let qa = finiteQuat(a);
  let dot = qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3];
  if (dot < 0) {
    qb = qb.map((value) => -value);
    dot = -dot;
  }
  if (dot > 0.9995) {
    return quat.norm([
      lerp(qa[0], qb[0], t),
      lerp(qa[1], qb[1], t),
      lerp(qa[2], qb[2], t),
      lerp(qa[3], qb[3], t),
    ]);
  }
  const theta = Math.acos(clamp(dot, -1, 1));
  const sinTheta = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / sinTheta;
  const wb = Math.sin(t * theta) / sinTheta;
  return quat.norm([
    qa[0] * wa + qb[0] * wb,
    qa[1] * wa + qb[1] * wb,
    qa[2] * wa + qb[2] * wb,
    qa[3] * wa + qb[3] * wb,
  ]);
}

function smallestPlaneNormal(positions) {
  const covariance = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < VERTEX_COUNT; i++) {
    const p = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) covariance[r][c] += p[r] * p[c];
    }
  }
  const eigenvectors = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];

  for (let iteration = 0; iteration < 14; iteration++) {
    let p = 0;
    let q = 1;
    let largest = 0;
    for (let r = 0; r < 3; r++) {
      for (let c = r + 1; c < 3; c++) {
        const value = Math.abs(covariance[r][c]);
        if (value > largest) {
          largest = value;
          p = r;
          q = c;
        }
      }
    }
    if (largest < 1e-10) break;
    const app = covariance[p][p];
    const aqq = covariance[q][q];
    const apq = covariance[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    covariance[p][p] = app - t * apq;
    covariance[q][q] = aqq + t * apq;
    covariance[p][q] = 0;
    covariance[q][p] = 0;
    for (let k = 0; k < 3; k++) {
      if (k === p || k === q) continue;
      const akp = covariance[k][p];
      const akq = covariance[k][q];
      covariance[k][p] = c * akp - s * akq;
      covariance[p][k] = covariance[k][p];
      covariance[k][q] = s * akp + c * akq;
      covariance[q][k] = covariance[k][q];
    }
    for (let k = 0; k < 3; k++) {
      const vkp = eigenvectors[k][p];
      const vkq = eigenvectors[k][q];
      eigenvectors[k][p] = c * vkp - s * vkq;
      eigenvectors[k][q] = s * vkp + c * vkq;
    }
  }

  let axis = 0;
  let smallest = Infinity;
  for (let i = 0; i < 3; i++) {
    if (covariance[i][i] < smallest) {
      smallest = covariance[i][i];
      axis = i;
    }
  }
  return safeNorm([eigenvectors[0][axis], eigenvectors[1][axis], eigenvectors[2][axis]], UP);
}

function prepareRestPose(sys, scrap) {
  const normal = smallestPlaneNormal(scrap.geometry.positions);
  const align = quatFromTo(normal, UP);
  const radialAngle = Number.isFinite(scrap.scatterAngle)
    ? scrap.scatterAngle
    : Math.atan2(-scrap.pos[2], scrap.pos[0]);
  const yaw = quat.fromAxisAngle(UP, radialAngle + (hash01(scrap.seed * 3.7) - 0.5) * 0.55);
  scrap.restQuat = quat.norm(quat.multiply(yaw, align));
}

function geometryMinY(geometry, orientation) {
  let minY = Infinity;
  for (let i = 0; i < VERTEX_COUNT; i++) {
    const p = rotateVecByQuat(orientation, [
      geometry.positions[i * 3],
      geometry.positions[i * 3 + 1],
      geometry.positions[i * 3 + 2],
    ]);
    if (Number.isFinite(p[1])) minY = Math.min(minY, p[1]);
  }
  return Number.isFinite(minY) ? minY : 0;
}

function nudgeOutsidePotato(sys, scrap, dt, initial) {
  const shadow = sys.potatoShadowInfo || { rx: 1.24, rz: 0.64 };
  const rx = Math.max(0.45, Number.isFinite(shadow.rx) ? shadow.rx : 1.24);
  const rz = Math.max(0.35, Number.isFinite(shadow.rz) ? shadow.rz : 0.64);
  const nx = scrap.pos[0] / rx;
  const nz = scrap.pos[2] / rz;
  const radial = Math.hypot(nx, nz);
  const edgePadding = clamp((scrap.shadowRadius || 0.12) / Math.min(rx, rz), 0, 0.35);
  if (radial >= 1.04 + edgePadding) return false;

  const angle = Number.isFinite(scrap.scatterAngle)
    ? scrap.scatterAngle
    : radial > 0.04 ? Math.atan2(nz, nx) : hash01(scrap.seed) * Math.PI * 2;
  const targetX = Math.cos(angle) * (rx + 0.12 + hash01(scrap.seed + 2) * 0.26 + edgePadding * 0.35);
  const targetZ = Math.sin(angle) * (rz + 0.10 + hash01(scrap.seed + 5) * 0.22 + edgePadding * 0.35);
  const follow = 1 - Math.exp(-(initial ? 3.8 : 1.6) * dt);
  scrap.pos[0] = lerp(scrap.pos[0], targetX, follow * (initial ? 0.62 : 0.30));
  scrap.pos[2] = lerp(scrap.pos[2], targetZ, follow * (initial ? 0.62 : 0.30));
  scrap.vel[0] += Math.cos(angle) * (initial ? 0.55 : 0.10);
  scrap.vel[2] += Math.sin(angle) * (initial ? 0.55 : 0.10);
  return true;
}

function stepPeels(sys, dt) {
  if (!sys) return;
  const step = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.05);
  sys.dt = step || 1 / 60;
  sys.time = (Number.isFinite(sys.time) ? sys.time : 0) + sys.dt;
  sys.justLanded = false;
  sys.landingStrength = 0;

  for (let i = sys.scraps.length - 1; i >= 0; i--) {
    const scrap = sys.scraps[i];
    scrap.justLanded = false;

    if (scrap.retiring) {
      scrap.retireTime += sys.dt;
      scrap.fade = clamp(1 - scrap.retireTime / RETIRE_SECONDS, 0, 1);
      if (scrap.fade <= 0) sys.scraps.splice(i, 1);
      continue;
    }
    if (scrap.asleep) continue;

    const air = !scrap.contact;
    scrap.vel[1] -= 9.8 * sys.dt;
    const speed = Math.hypot(scrap.vel[0], scrap.vel[1], scrap.vel[2]);
    const drag = Math.exp(-(0.34 + Math.min(speed, 4) * 0.055) * sys.dt);
    scrap.vel[0] *= drag;
    scrap.vel[1] *= drag;
    scrap.vel[2] *= drag;

    if (air) {
      const phase = scrap.seed * 1.71;
      scrap.vel[0] += Math.sin(sys.time * 7.3 + phase) * 0.24 * sys.dt;
      scrap.vel[2] += Math.cos(sys.time * 5.9 + phase * 1.37) * 0.30 * sys.dt;
      scrap.vel[1] += Math.sin(sys.time * 9.1 + phase * 0.8) * 0.055 * sys.dt;
      scrap.angular[0] += Math.sin(sys.time * 5.2 + phase) * 0.45 * sys.dt;
      scrap.angular[2] += Math.cos(sys.time * 6.4 + phase) * 0.40 * sys.dt;
    }

    scrap.pos[0] += scrap.vel[0] * sys.dt;
    scrap.pos[1] += scrap.vel[1] * sys.dt;
    scrap.pos[2] += scrap.vel[2] * sys.dt;

    const angularDamping = Math.exp(-(air ? 0.48 : 7.8) * sys.dt);
    scrap.angular[0] *= angularDamping;
    scrap.angular[1] *= angularDamping;
    scrap.angular[2] *= angularDamping;
    const spinSpeed = Math.hypot(scrap.angular[0], scrap.angular[1], scrap.angular[2]);
    if (spinSpeed > 1e-7) {
      const deltaRotation = quat.fromAxisAngle(
        [scrap.angular[0] / spinSpeed, scrap.angular[1] / spinSpeed, scrap.angular[2] / spinSpeed],
        spinSpeed * sys.dt,
      );
      scrap.quat = quat.norm(quat.multiply(deltaRotation, scrap.quat));
    }

    let minY = geometryMinY(scrap.geometry, scrap.quat);
    let worldMinY = scrap.pos[1] + minY;
    if (worldMinY < TABLE_CONTACT_Y) {
      const impact = Math.max(0, -scrap.vel[1]);
      scrap.pos[1] += TABLE_CONTACT_Y - worldMinY;

      if (!scrap.hasLanded) {
        scrap.hasLanded = true;
        prepareRestPose(sys, scrap);
        if (impact > 0.12) {
          scrap.justLanded = true;
          sys.justLanded = true;
          sys.landingStrength = clamp(impact / 4.2, 0.08, 1);
          if (typeof sys.onPeelLand === 'function') sys.onPeelLand(scrap, sys.landingStrength);
        }
        nudgeOutsidePotato(sys, scrap, sys.dt, true);
      } else {
        nudgeOutsidePotato(sys, scrap, sys.dt, false);
      }

      scrap.vel[1] = impact > 0.32 ? impact * 0.18 : 0;
      const friction = Math.exp(-7.4 * sys.dt);
      scrap.vel[0] *= friction;
      scrap.vel[2] *= friction;
      scrap.contact = true;
      scrap.contactTime += sys.dt;

      if (scrap.restQuat) {
        scrap.quat = quatSlerp(scrap.quat, scrap.restQuat, 1 - Math.exp(-7.5 * sys.dt));
        minY = geometryMinY(scrap.geometry, scrap.quat);
        worldMinY = scrap.pos[1] + minY;
        scrap.pos[1] += TABLE_CONTACT_Y - worldMinY;
      }

      const linearSpeed = Math.hypot(scrap.vel[0], scrap.vel[1], scrap.vel[2]);
      const angularSpeed = Math.hypot(scrap.angular[0], scrap.angular[1], scrap.angular[2]);
      if (scrap.contactTime > 0.42 && linearSpeed < 0.075 && angularSpeed < 0.16 && scrap.restQuat) {
        nudgeOutsidePotato(sys, scrap, sys.dt, true);
        scrap.quat = scrap.restQuat;
        minY = geometryMinY(scrap.geometry, scrap.quat);
        worldMinY = scrap.pos[1] + minY;
        scrap.pos[1] += TABLE_CONTACT_Y - worldMinY;
        scrap.vel = [0, 0, 0];
        scrap.angular = [0, 0, 0];
        scrap.asleep = true;
        scrap.contact = true;
      }
    } else {
      scrap.contact = false;
    }
  }
}

function cameraData(cam) {
  const eye = finiteVec(cam?.eye || cam?.position, [0, 3.2, 4.2]);
  let viewProj = cam?.viewProj;
  if (!viewProj && cam?.view && cam?.proj) viewProj = m4.multiply(cam.proj, cam.view);
  if (!viewProj || !Array.from(viewProj).every(Number.isFinite)) viewProj = m4.identity();
  return { eye, viewProj };
}

function drawGeometry(gl, sys, geometry, modelMatrix, varietyIdx, opacity) {
  const locations = sys.uniforms;
  const variety = VARIETIES[clamp(Math.floor(varietyIdx), 0, VARIETIES.length - 1)] || VARIETIES[0];
  gl.uniformMatrix4fv(locations.uModel, false, modelMatrix);
  const basis = sys.localToWorld;
  basis[0] = modelMatrix[0];
  basis[1] = modelMatrix[1];
  basis[2] = modelMatrix[2];
  basis[3] = modelMatrix[4];
  basis[4] = modelMatrix[5];
  basis[5] = modelMatrix[6];
  basis[6] = modelMatrix[8];
  basis[7] = modelMatrix[9];
  basis[8] = modelMatrix[10];
  gl.uniformMatrix3fv(locations.uLocalToWorld, false, basis);
  gl.uniform3fv(locations.uSkinDark, variety.skinDark);
  gl.uniform3fv(locations.uSkinLight, variety.skinLight);
  gl.uniform3fv(locations.uSkinInner, variety.skinInner);
  gl.uniform3fv(locations.uFleshBase, variety.fleshBase);
  gl.uniform1f(locations.uChar, variety.charAmount);
  gl.uniform1f(locations.uOpacity, clamp(opacity, 0, 1));
  gl.bindBuffer(gl.ARRAY_BUFFER, sys.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, geometry.data, gl.DYNAMIC_DRAW);
  gl.drawElements(gl.TRIANGLES, geometry.count, gl.UNSIGNED_SHORT, 0);
}

function drawPeels(gl, sys, cam, potatoModel, rotMat, sunDir, time) {
  if (!gl || !sys) return;
  const previousProgram = gl.getParameter(gl.CURRENT_PROGRAM);
  const previousVao = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
  const cullWasEnabled = gl.isEnabled(gl.CULL_FACE);
  const blendWasEnabled = gl.isEnabled(gl.BLEND);
  const previousBlendSrc = gl.getParameter(gl.BLEND_SRC_RGB);
  const previousBlendDst = gl.getParameter(gl.BLEND_DST_RGB);
  const previousBlendSrcAlpha = gl.getParameter(gl.BLEND_SRC_ALPHA);
  const previousBlendDstAlpha = gl.getParameter(gl.BLEND_DST_ALPHA);
  const previousBlendEquationRgb = gl.getParameter(gl.BLEND_EQUATION_RGB);
  const previousBlendEquationAlpha = gl.getParameter(gl.BLEND_EQUATION_ALPHA);
  const previousDepthMask = gl.getParameter(gl.DEPTH_WRITEMASK);

  if (potatoModel?.shadowInfo) sys.potatoShadowInfo = potatoModel.shadowInfo;
  if (potatoModel?.bounds) sys.potatoBounds = potatoModel.bounds;

  const { eye, viewProj } = cameraData(cam);
  sys.cameraEye = [...eye];
  const light = safeNorm(sunDir, SUN_DIR);
  const locations = sys.uniforms;
  gl.useProgram(sys.program);
  gl.bindVertexArray(sys.vao);
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.BLEND);
  gl.depthMask(true);
  gl.uniformMatrix4fv(locations.uViewProj, false, viewProj);
  gl.uniform3fv(locations.uCamera, eye);
  gl.uniform3fv(locations.uSunDir, light);
  gl.uniform1f(locations.uTime, Number.isFinite(time) ? time : sys.time || 0);

  if (sys.active?.geometry) {
    const varietyIdx = sys.active.varietyIdx ?? potatoModel?.varietyIdx ?? 0;
    gl.uniform1f(locations.uSeed, sys.active.seed);
    drawGeometry(gl, sys, sys.active.geometry, rotationOrIdentity(rotMat), varietyIdx, 1);
  }

  for (const scrap of sys.scraps) {
    if (scrap.retiring || scrap.fade < 0.999) continue;
    const modelMatrix = m4.multiply(m4.translate(scrap.pos), m4.fromQuat(scrap.quat));
    gl.uniform1f(locations.uSeed, scrap.seed);
    drawGeometry(gl, sys, scrap.geometry, modelMatrix, scrap.varietyIdx, 1);
  }

  const fading = sys.scraps.filter((scrap) => scrap.retiring || scrap.fade < 0.999);
  if (fading.length) {
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const scrap of fading) {
      const modelMatrix = m4.multiply(m4.translate(scrap.pos), m4.fromQuat(scrap.quat));
      gl.uniform1f(locations.uSeed, scrap.seed);
      drawGeometry(gl, sys, scrap.geometry, modelMatrix, scrap.varietyIdx, scrap.fade);
    }
  }

  gl.bindVertexArray(previousVao);
  gl.useProgram(previousProgram);
  gl.depthMask(previousDepthMask);
  if (blendWasEnabled) {
    gl.enable(gl.BLEND);
    gl.blendEquationSeparate(previousBlendEquationRgb, previousBlendEquationAlpha);
    gl.blendFuncSeparate(previousBlendSrc, previousBlendDst, previousBlendSrcAlpha, previousBlendDstAlpha);
  } else {
    gl.disable(gl.BLEND);
  }
  if (cullWasEnabled) gl.enable(gl.CULL_FACE);
  else gl.disable(gl.CULL_FACE);
}

function getTableShadowPoints(sys) {
  if (!sys) return [];
  const points = [];
  const light = safeNorm(SUN_DIR, [-0.44, 0.83, 0.34]);
  for (const scrap of sys.scraps) {
    if (points.length >= MAX_SCRAPS) break;
    if (scrap.fade <= 0.01) continue;
    const height = Math.max(0, scrap.pos[1] - TABLE_CONTACT_Y);
    if (height > 3.2) continue;
    const shadowLength = Math.hypot(light[0], light[2]) / Math.max(0.15, light[1]);
    const x = scrap.pos[0] - light[0] * shadowLength * height * 0.42;
    const z = scrap.pos[2] - light[2] * shadowLength * height * 0.42;
    const alpha = clamp((scrap.asleep ? 0.25 : 0.19) * scrap.fade * (1 - height * 0.24), 0, 0.26);
    const baseRadius = scrap.shadowRadius || clamp((scrap.radius || 0.2) * 0.55, 0.07, 0.26);
    points.push({
      x: Number.isFinite(x) ? x : scrap.pos[0],
      z: Number.isFinite(z) ? z : scrap.pos[2],
      r: clamp(baseRadius * (1 + height * 0.12), 0.055, 0.34),
      alpha,
    });
  }
  return points;
}

export function createPeelSystem(gl) {
  const program = compileProgram(gl, PEEL_VERTEX_SHADER, PEEL_FRAGMENT_SHADER, 'peel_physics');
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ebo = gl.createBuffer();

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, VERTEX_COUNT * VERTEX_STRIDE, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_STRIDE, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, VERTEX_STRIDE, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, VERTEX_STRIDE, 6 * 4);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, PEEL_INDICES, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const uniform = (name) => gl.getUniformLocation(program, name);
  return {
    gl,
    program,
    vao,
    vbo,
    ebo,
    localToWorld: new Float32Array(9),
    uniforms: {
      uModel: uniform('uModel'),
      uViewProj: uniform('uViewProj'),
      uCamera: uniform('uCamera'),
      uSunDir: uniform('uSunDir'),
      uSkinDark: uniform('uSkinDark'),
      uSkinLight: uniform('uSkinLight'),
      uSkinInner: uniform('uSkinInner'),
      uFleshBase: uniform('uFleshBase'),
      uLocalToWorld: uniform('uLocalToWorld'),
      uTime: uniform('uTime'),
      uSeed: uniform('uSeed'),
      uChar: uniform('uChar'),
      uOpacity: uniform('uOpacity'),
    },
    active: null,
    scraps: [],
    rng: mulberry32(0x51ee7),
    dt: 1 / 60,
    time: 0,
    varietyIdx: 0,
    scatterSerial: 0,
    quickPeelStep: 0,
    cameraEye: null,
    potatoShadowInfo: null,
    potatoBounds: null,
    justLanded: false,
    landingStrength: 0,
    onPeelLand: null,
  };
}

export function resetPeels(sys) {
  if (!sys) return;
  sys.active = null;
  sys.scraps.length = 0;
  sys.justLanded = false;
  sys.landingStrength = 0;
  sys.time = 0;
  sys.varietyIdx = 0;
  sys.scatterSerial = 0;
  sys.quickPeelStep = 0;
  sys.cameraEye = null;
  sys.potatoShadowInfo = null;
  sys.potatoBounds = null;
}

export { beginPeel, updatePeel, endPeel, triggerQuickPeel, stepPeels, drawPeels, getTableShadowPoints };
