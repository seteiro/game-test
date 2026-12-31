// Procedural kraft-paper stage and steam for Peel the Potato.
// WebGL2 only: every shader in this module is GLSL ES 3.00.

import { compileProgram } from './math3d.js';
import { POTATO_CENTER, SUN_DIR, TABLE_Y } from './contract.js';

const TABLE_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;

uniform mat4 uViewProj;

out vec3 vWorldPos;

void main() {
  vWorldPos = aPosition;
  gl_Position = uViewProj * vec4(aPosition, 1.0);
}
`;

const TABLE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

in vec3 vWorldPos;
out vec4 fragColor;

uniform mat4 uViewProj;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform float uTime;
uniform vec4 uPotatoShadow;
uniform float uPotatoAngle;
uniform int uPeelCount;
uniform vec4 uPeelShadows[36];

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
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
  mat2 turn = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) {
    value += amplitude * valueNoise(p);
    p = turn * p + vec2(7.1, 3.7);
    amplitude *= 0.5;
  }
  return value / 0.875;
}

vec3 srgbToLinear(vec3 color) {
  return mix(
    color / 12.92,
    pow((color + 0.055) / 1.055, vec3(2.4)),
    step(vec3(0.04045), color)
  );
}

vec3 acesFilmic(vec3 color) {
  return clamp(
    (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14),
    0.0,
    1.0
  );
}

// Calm, low-frequency paper facets. Fold ridges repeat every 1.8–2.2 world
// units and stay broad and soft; the fine recycled-paper grain is added later.
float paperRelief(vec2 p) {
  float broad = fbm(p * 0.42 + vec2(2.7, 8.1));
  float secondary = fbm(p * 0.58 + vec2(9.4, 1.3));

  float foldA = abs(sin(dot(p, normalize(vec2(0.93, 0.37))) * 1.48 + broad * 0.85));
  float foldB = abs(sin(dot(p, normalize(vec2(-0.31, 0.95))) * 1.72 + secondary * 0.70));
  foldA = 1.0 - smoothstep(0.015, 0.34, foldA);
  foldB = 1.0 - smoothstep(0.020, 0.36, foldB);

  float facet = smoothstep(0.22, 0.78, broad * 0.65 + secondary * 0.35);
  return 0.20 + broad * 0.40 + (facet - 0.5) * 0.10 + foldA * 0.045 + foldB * 0.032;
}

vec2 rotate2(vec2 p, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return mat2(c, s, -s, c) * p;
}

float potatoContactShadow(vec2 p, vec2 sunOffset) {
  float radii = max(min(uPotatoShadow.z, uPotatoShadow.w), 0.001);
  if (radii <= 0.001) return 0.0;

  vec2 center = uPotatoShadow.xy;
  vec2 q = rotate2(p - center, uPotatoAngle);
  float d = length(q / max(uPotatoShadow.zw, vec2(radii)));
  float ambient = (1.0 - smoothstep(0.28, 1.52, d)) * 0.32;
  ambient += exp(-d * d * 1.70) * 0.24;

  // The cast shadow leans gently away from the sun while the tight AO stays
  // beneath the potato, giving the low, heavy body a believable contact edge.
  vec2 sunQ = rotate2(p - center - sunOffset * 0.28, uPotatoAngle);
  float sunD = length(sunQ / max(uPotatoShadow.zw * vec2(1.08, 1.24), vec2(radii)));
  float directional = (1.0 - smoothstep(0.08, 1.50, sunD)) * 0.30;
  return ambient + directional;
}

void main() {
  vec2 p = vWorldPos.xz;
  float relief = paperRelief(p);
  float reliefX = paperRelief(p + vec2(0.025, 0.0));
  float reliefZ = paperRelief(p + vec2(0.0, 0.025));
  // 70% softer than the old stucco-like bump: 7.0 -> 2.1.
  vec3 normal = normalize(vec3((relief - reliefX) * 2.1, 1.0, (relief - reliefZ) * 2.1));

  vec3 sunDir = normalize(uSunDir);
  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  float diffuse = max(dot(normal, sunDir), 0.0);

  // Warm matte kraft stock (#d6ba90), with only quiet low-frequency pulp
  // variation. All albedo values are converted to linear light before shading.
  float pulp = fbm(p * 0.30 + vec2(2.1, 8.4));
  float mottling = fbm(p * 0.72 + vec2(11.0, 3.0));
  vec3 paper = srgbToLinear(vec3(214.0, 186.0, 144.0) / 255.0);
  paper *= 0.970 + pulp * 0.060;
  vec3 pulpShadow = srgbToLinear(vec3(185.0, 151.0, 107.0) / 255.0);
  paper = mix(paper, pulpShadow, smoothstep(0.58, 0.90, mottling) * 0.045);
  paper *= 0.975 + relief * 0.055;

  // Sparse, crisp umber pulp flecks. The coarse jittered grid keeps dots
  // well separated; a much finer layer supplies the occasional pinhead fiber.
  vec2 speckleUv = p * 8.5;
  vec2 speckleCell = floor(speckleUv);
  vec2 speckleLocal = fract(speckleUv);
  float speckleSeed = hash21(speckleCell);
  vec2 speckleCenter = vec2(
    hash21(speckleCell + vec2(13.1, 7.7)),
    hash21(speckleCell + vec2(71.7, 29.3))
  );
  float speckleDistance = length(speckleLocal - speckleCenter);
  float speckleRadius = mix(0.055, 0.115, hash21(speckleCell + vec2(41.3, 19.1)));
  float speckleAA = max(fwidth(speckleDistance), 0.001);
  float speckle = (1.0 - smoothstep(speckleRadius - speckleAA, speckleRadius + speckleAA, speckleDistance))
    * step(0.955, speckleSeed);

  vec2 fineUv = p * 19.0;
  vec2 fineCell = floor(fineUv);
  vec2 fineLocal = fract(fineUv);
  float fineSeed = hash21(fineCell);
  vec2 fineCenter = vec2(
    hash21(fineCell + vec2(23.9, 61.2)),
    hash21(fineCell + vec2(87.1, 11.8))
  );
  float fineDistance = length(fineLocal - fineCenter);
  float fineRadius = mix(0.035, 0.065, fineSeed);
  float fineAA = max(fwidth(fineDistance), 0.001);
  float fineSpeck = (1.0 - smoothstep(fineRadius - fineAA, fineRadius + fineAA, fineDistance))
    * step(0.994, fineSeed);

  vec3 umber = srgbToLinear(vec3(77.0, 52.0, 32.0) / 255.0);
  paper = mix(paper, umber, max(speckle * 0.90, fineSpeck * 0.62));

  // Ultra-fine horizontal/vertical fibers, kept below the readable speck layer.
  float fiberH = smoothstep(0.82, 0.97, valueNoise(p * vec2(90.0, 430.0) + vec2(3.7, 1.9)));
  float fiberV = smoothstep(0.88, 0.98, valueNoise(p * vec2(430.0, 90.0) + vec2(8.1, 5.3)));
  float fiber = max(fiberH * 0.65, fiberV * 0.35);
  paper *= 1.0 - fiber * 0.035;

  // Broad afternoon window-blind bands run from screen top-left to bottom-right.
  // Their roughly one-unit alternating lit/shadow widths and smooth penumbra
  // stay readable without turning into hard graphic stripes or noisy dapple.
  vec2 beamDirection = normalize(vec2(0.78, 0.66));
  vec2 beamAcross = vec2(-beamDirection.y, beamDirection.x);
  float beamLateral = dot(p, beamAcross);
  float slowDrift = fbm(p * 0.18 + vec2(4.0, 9.0));
  float blindWave = 0.5 + 0.5 * sin(beamLateral * 3.35 + slowDrift * 0.28 + uTime * 0.003);
  float sunbeams = smoothstep(0.24, 0.76, blindWave);
  sunbeams *= mix(0.84, 1.0, smoothstep(0.12, 0.88, fbm(p * 0.16 + vec2(7.3, 2.8))));

  // Analytical contact occlusion under the potato and every resting peel scrap.
  vec2 sunOffset = -sunDir.xz / max(sunDir.y, 0.18);
  float contactAO = potatoContactShadow(p, sunOffset);
  float peelAO = 0.0;
  for (int i = 0; i < 36; i++) {
    if (i >= uPeelCount) break;
    vec4 peel = uPeelShadows[i];
    float radius = max(peel.z, 0.002);
    float alpha = smoothstep(0.0, 0.26, clamp(peel.w, 0.0, 1.0));
    float d = length((p - peel.xy) / vec2(1.0, 0.82));
    float sunD = length((p - peel.xy - sunOffset * radius * 0.65) / vec2(1.12, 0.92));
    peelAO += (1.0 - smoothstep(radius * 0.10, radius * 1.28, d)) * alpha * 0.38;
    peelAO += (1.0 - smoothstep(radius * 0.05, radius * 1.80, sunD)) * alpha * 0.14;
  }

  float occlusion = clamp(contactAO + min(peelAO, 0.62), 0.0, 0.92);
  vec3 ambient = paper * vec3(0.640, 0.600, 0.550) * (1.0 - occlusion * 0.42);
  vec3 direct = paper * vec3(1.050, 0.900, 0.800) * (0.18 + diffuse * 0.30);
  direct *= 1.0 - clamp(contactAO * 0.48 + peelAO * 0.62, 0.0, 0.72);
  vec3 color = ambient + direct;

  // Creamy golden light versus a 14–18% warm-brown shadow band.
  color *= mix(vec3(0.83, 0.77, 0.66), vec3(1.03, 1.00, 0.91), sunbeams);
  color += paper * vec3(0.075, 0.045, 0.012) * sunbeams;

  // Faint paper sheen catches only the high points; this must remain matte.
  vec3 halfDir = normalize(sunDir + viewDir);
  float sheen = pow(max(dot(normal, halfDir), 0.0), 20.0) * 0.008;
  color += vec3(1.0, 0.88, 0.67) * sheen;

  // Deep warm umber (#6f5030) melts into the contact shadow instead of reading
  // as a grey decal, while the tight AO anchors the potato and peel scraps.
  vec3 contactUmber = srgbToLinear(vec3(111.0, 80.0, 48.0) / 255.0) * 1.45;
  color = mix(color, color * contactUmber, occlusion * 0.72);

  // Restrained warm edge vignette, followed by a subtle filmic shoulder.
  float radial = length(p * vec2(0.72, 1.0));
  float vignette = smoothstep(2.8, 10.5, radial);
  color *= mix(1.0, 0.90, vignette * 0.50);
  color = mix(color, color * vec3(1.025, 0.975, 0.90), vignette * 0.18);
  color = acesFilmic(color * vec3(0.87, 0.86, 0.83));
  color = pow(color, vec3(1.0 / 2.2));

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

const STEAM_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;
layout(location = 1) in float aSeed;
layout(location = 2) in float aPhase;
layout(location = 3) in vec2 aOffset;
layout(location = 4) in vec2 aSize;
layout(location = 5) in float aSpeed;

uniform mat4 uViewProj;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uSteamOrigin;
uniform float uTime;

out vec2 vUv;
out float vAlpha;
out float vSeed;
out float vAge;

void main() {
  float age = fract(aPhase + uTime * aSpeed);
  float rise = 1.55 + aSeed * 1.15;
  float width = aSize.x * (0.55 + age * 0.85);
  float height = aSize.y * (0.75 + age * 0.55);

  vec3 center = uSteamOrigin;
  center.x += aOffset.x + sin(age * 5.5 + aSeed * 17.0) * 0.10 * age + age * age * 0.12;
  center.z += aOffset.y + cos(age * 4.2 + aSeed * 11.0) * 0.08 * age;
  center.y += age * rise;

  float twist = sin(age * 3.0 + aSeed * 8.0) * 0.18 * age;
  vec3 right = uCamRight * cos(twist) + uCamUp * sin(twist);
  vec3 up = -uCamRight * sin(twist) + uCamUp * cos(twist);
  vec3 worldPos = center + right * aCorner.x * width + up * (aCorner.y - 0.5) * height;

  vUv = vec2(aCorner.x * 0.5 + 0.5, aCorner.y);
  vAlpha = (0.55 + aSeed * 0.45) * (0.82 + 0.18 * sin(aSeed * 31.0 + age * 4.0));
  vSeed = aSeed;
  vAge = age;
  gl_Position = uViewProj * vec4(worldPos, 1.0);
}
`;

const STEAM_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
in float vAlpha;
in float vSeed;
in float vAge;
out vec4 fragColor;

uniform float uTime;
uniform float uSteamStrength;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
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
  mat2 turn = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    value += amplitude * valueNoise(p);
    p = turn * p + vec2(5.7, 9.2);
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  float center = 0.5 + sin(vUv.y * 8.0 + vSeed * 20.0 + uTime * 0.35) * 0.055 * vUv.y;
  center += (valueNoise(vec2(vSeed * 19.0, vUv.y * 5.0 - vAge * 2.0)) - 0.5) * 0.08;
  float distanceToCore = abs(vUv.x - center);
  float width = mix(0.10, 0.34, pow(vUv.y, 0.70));
  float silhouette = 1.0 - smoothstep(width * 0.30, width, distanceToCore);

  float billow = fbm(vec2(vUv.x * 4.2 + vSeed * 13.0, vUv.y * 5.5 - vAge * 3.0 - uTime * 0.09));
  float texture = smoothstep(0.32, 0.72, billow);
  float fade = smoothstep(0.0, 0.12, vAge) * (1.0 - smoothstep(0.48, 1.0, vAge));
  float alpha = silhouette * (0.35 + texture * 0.65) * fade * vAlpha * uSteamStrength * 0.34;
  if (alpha < 0.003) discard;

  vec3 color = mix(vec3(0.93, 0.88, 0.76), vec3(1.0, 0.985, 0.93), billow);
  fragColor = vec4(color, alpha);
}
`;

const MAX_PEEL_SHADOWS = 36;
const STEAM_WISP_COUNT = 20;

function clamp01(value) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function normalize3(vector, fallback) {
  const source = vector || fallback;
  const x = Number.isFinite(source[0]) ? source[0] : fallback[0];
  const y = Number.isFinite(source[1]) ? source[1] : fallback[1];
  const z = Number.isFinite(source[2]) ? source[2] : fallback[2];
  const length = Math.hypot(x, y, z);
  if (length < 1e-6) {
    const fallbackLength = Math.hypot(fallback[0], fallback[1], fallback[2]) || 1;
    return [fallback[0] / fallbackLength, fallback[1] / fallbackLength, fallback[2] / fallbackLength];
  }
  return [x / length, y / length, z / length];
}

function createTableGeometry(gl) {
  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  const x = 14;
  const y = TABLE_Y;
  const vertices = new Float32Array([
    -x, y, -x,  x, y, -x,  x, y,  x,
    -x, y, -x,  x, y,  x, -x, y,  x,
  ]);

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { vao, buffer };
}

function createSteamGeometry(gl) {
  const vao = gl.createVertexArray();
  const cornerBuffer = gl.createBuffer();
  const instanceBuffer = gl.createBuffer();
  const corners = new Float32Array([
    -1, 0,  1, 0,  1, 1,
    -1, 0,  1, 1, -1, 1,
  ]);
  const instances = new Float32Array(STEAM_WISP_COUNT * 8);

  // Deterministic, staggered wisps keep the plume organic without random pop-in.
  let state = 0x9e3779b9;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  for (let i = 0; i < STEAM_WISP_COUNT; i++) {
    const seed = random();
    const phase = random();
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * 0.30;
    const offset = i * 8;
    instances[offset + 0] = seed;
    instances[offset + 1] = phase;
    instances[offset + 2] = Math.cos(angle) * radius;
    instances[offset + 3] = Math.sin(angle) * radius * 0.72;
    instances[offset + 4] = 0.12 + random() * 0.11;
    instances[offset + 5] = 0.52 + random() * 0.40;
    instances[offset + 6] = 0.075 + random() * 0.045;
    instances[offset + 7] = random();
  }

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, instances, gl.STATIC_DRAW);
  const stride = 8 * 4;
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 1, gl.FLOAT, false, stride, 0 * 4);
  gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 1 * 4);
  gl.vertexAttribDivisor(2, 1);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 2 * 4);
  gl.vertexAttribDivisor(3, 1);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 2, gl.FLOAT, false, stride, 4 * 4);
  gl.vertexAttribDivisor(4, 1);
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 1, gl.FLOAT, false, stride, 6 * 4);
  gl.vertexAttribDivisor(5, 1);
  gl.bindVertexArray(null);

  return { vao, cornerBuffer, instanceBuffer };
}

export function createStageRenderer(gl) {
  const tableProgram = compileProgram(gl, TABLE_VERTEX_SHADER, TABLE_FRAGMENT_SHADER, 'stage-paper-table');
  const steamProgram = compileProgram(gl, STEAM_VERTEX_SHADER, STEAM_FRAGMENT_SHADER, 'stage-paper-steam');
  const tableGeometry = createTableGeometry(gl);
  const steamGeometry = createSteamGeometry(gl);

  const tableUniforms = {
    viewProj: gl.getUniformLocation(tableProgram, 'uViewProj'),
    cameraPos: gl.getUniformLocation(tableProgram, 'uCameraPos'),
    sunDir: gl.getUniformLocation(tableProgram, 'uSunDir'),
    time: gl.getUniformLocation(tableProgram, 'uTime'),
    potatoShadow: gl.getUniformLocation(tableProgram, 'uPotatoShadow'),
    potatoAngle: gl.getUniformLocation(tableProgram, 'uPotatoAngle'),
    peelCount: gl.getUniformLocation(tableProgram, 'uPeelCount'),
    peelShadows: gl.getUniformLocation(tableProgram, 'uPeelShadows[0]'),
  };

  const steamUniforms = {
    viewProj: gl.getUniformLocation(steamProgram, 'uViewProj'),
    camRight: gl.getUniformLocation(steamProgram, 'uCamRight'),
    camUp: gl.getUniformLocation(steamProgram, 'uCamUp'),
    steamOrigin: gl.getUniformLocation(steamProgram, 'uSteamOrigin'),
    time: gl.getUniformLocation(steamProgram, 'uTime'),
    steamStrength: gl.getUniformLocation(steamProgram, 'uSteamStrength'),
  };

  const peelShadowData = new Float32Array(MAX_PEEL_SHADOWS * 4);
  const steamOrigin = [POTATO_CENTER[0], POTATO_CENTER[1] + 0.25, POTATO_CENTER[2]];
  let steamStrength = 0.045;

  function drawTable(cam, sunDir, potatoShadow, peelShadows, time) {
    if (!cam || !cam.viewProj) return;

    const previousBlend = gl.isEnabled(gl.BLEND);
    const previousDepthTest = gl.isEnabled(gl.DEPTH_TEST);
    const previousDepthMask = gl.getParameter(gl.DEPTH_WRITEMASK);
    const previousCull = gl.isEnabled(gl.CULL_FACE);

    gl.useProgram(tableProgram);
    gl.bindVertexArray(tableGeometry.vao);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);

    const sun = normalize3(sunDir, SUN_DIR);
    const cameraPos = cam.eye || [0, 4, 5];
    gl.uniformMatrix4fv(tableUniforms.viewProj, false, cam.viewProj);
    gl.uniform3f(tableUniforms.cameraPos, cameraPos[0], cameraPos[1], cameraPos[2]);
    gl.uniform3f(tableUniforms.sunDir, sun[0], sun[1], sun[2]);
    gl.uniform1f(tableUniforms.time, Number.isFinite(time) ? time : 0);

    if (potatoShadow) {
      const rx = Math.max(0, Number.isFinite(potatoShadow.rx) ? potatoShadow.rx : 0);
      const rz = Math.max(0, Number.isFinite(potatoShadow.rz) ? potatoShadow.rz : 0);
      gl.uniform4f(
        tableUniforms.potatoShadow,
        Number.isFinite(potatoShadow.x) ? potatoShadow.x : POTATO_CENTER[0],
        Number.isFinite(potatoShadow.z) ? potatoShadow.z : POTATO_CENTER[2],
        rx,
        rz,
      );
      gl.uniform1f(tableUniforms.potatoAngle, Number.isFinite(potatoShadow.angle) ? potatoShadow.angle : 0);
    } else {
      gl.uniform4f(tableUniforms.potatoShadow, POTATO_CENTER[0], POTATO_CENTER[2], 0, 0);
      gl.uniform1f(tableUniforms.potatoAngle, 0);
    }

    const count = Array.isArray(peelShadows) ? Math.min(peelShadows.length, MAX_PEEL_SHADOWS) : 0;
    for (let i = 0; i < count; i++) {
      const shadow = peelShadows[i] || {};
      const offset = i * 4;
      peelShadowData[offset + 0] = Number.isFinite(shadow.x) ? shadow.x : 0;
      peelShadowData[offset + 1] = Number.isFinite(shadow.z) ? shadow.z : 0;
      peelShadowData[offset + 2] = Math.max(0, Number.isFinite(shadow.r) ? shadow.r : 0);
      peelShadowData[offset + 3] = clamp01(shadow.alpha);
    }
    gl.uniform1i(tableUniforms.peelCount, count);
    gl.uniform4fv(tableUniforms.peelShadows, peelShadowData);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.bindVertexArray(null);
    if (previousCull) gl.enable(gl.CULL_FACE);
    else gl.disable(gl.CULL_FACE);
    gl.depthMask(previousDepthMask);
    if (previousDepthTest) gl.enable(gl.DEPTH_TEST);
    else gl.disable(gl.DEPTH_TEST);
    if (previousBlend) gl.enable(gl.BLEND);
    else gl.disable(gl.BLEND);
  }

  function drawSteam(cam, peeledPercent, dt, time) {
    if (!cam || !cam.viewProj) return;

    const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 1 / 60));
    const peelTarget = clamp01((peeledPercent - 2) / 50);
    const targetStrength = 0.045 + peelTarget * 0.955;
    steamStrength += (targetStrength - steamStrength) * (1 - Math.exp(-safeDt * 3.2));

    const view = cam.view;
    const camRight = view ? [view[0], view[4], view[8]] : [1, 0, 0];
    const camUp = view ? [view[1], view[5], view[9]] : [0, 1, 0];

    const previousDepthTest = gl.isEnabled(gl.DEPTH_TEST);
    const previousCull = gl.isEnabled(gl.CULL_FACE);

    gl.useProgram(steamProgram);
    gl.bindVertexArray(steamGeometry.vao);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    gl.uniformMatrix4fv(steamUniforms.viewProj, false, cam.viewProj);
    gl.uniform3f(steamUniforms.camRight, camRight[0], camRight[1], camRight[2]);
    gl.uniform3f(steamUniforms.camUp, camUp[0], camUp[1], camUp[2]);
    gl.uniform3f(steamUniforms.steamOrigin, steamOrigin[0], steamOrigin[1], steamOrigin[2]);
    gl.uniform1f(steamUniforms.time, Number.isFinite(time) ? time : 0);
    gl.uniform1f(steamUniforms.steamStrength, steamStrength);

    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, STEAM_WISP_COUNT);

    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    if (previousCull) gl.enable(gl.CULL_FACE);
    else gl.disable(gl.CULL_FACE);
    if (previousDepthTest) gl.enable(gl.DEPTH_TEST);
    else gl.disable(gl.DEPTH_TEST);
  }

  return { drawTable, drawSteam };
}
