// Dedicated WebGL2 point-sprite particles for Peel the Potato.
// The 256-slot pool is dense and typed-array backed; stepFx/drawFx allocate nothing.

import { compileProgram } from './math3d.js';
import { TABLE_Y, VARIETIES, TOPPINGS } from './contract.js';

const CAPACITY = 256;
const STRIDE = 11; // position xyz, color rgba, size, type, rotation, seed
const TAU = Math.PI * 2;
const DEFAULT_CELEBRATION_CENTER = [0, 0.25, 0];

const PARTICLE_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec4 aColor;
layout(location = 2) in float aSize;
layout(location = 3) in float aType;
layout(location = 4) in float aRotation;
layout(location = 5) in float aSeed;

uniform mat4 uViewProj;
uniform float uPointScale;

out vec4 vColor;
out vec2 vRotation;
out float vSeed;
flat out int vType;

void main() {
  vec4 clip = uViewProj * vec4(aPosition, 1.0);
  gl_Position = clip;
  gl_PointSize = clamp(aSize * uPointScale / max(clip.w, 0.1), 1.5, 72.0);
  vColor = aColor;
  vRotation = vec2(cos(aRotation), sin(aRotation));
  vSeed = aSeed;
  vType = int(aType + 0.5);
}
`;

const PARTICLE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

in vec4 vColor;
in vec2 vRotation;
in float vSeed;
flat in int vType;

uniform float uTime;

out vec4 fragColor;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float coverage(float signedDistance) {
  float aa = max(fwidth(signedDistance), 0.008);
  return 1.0 - smoothstep(-aa, aa, signedDistance);
}

// Irregular convex polygon distance. Positive is outside.
float jaggedPolygon(vec2 p, float radius, float sides, float phase, float jag) {
  float angle = atan(p.y, p.x + 0.0000001);
  float sector = TAU / sides;
  float local = mod(angle + 0.5 * sector, sector) - 0.5 * sector;
  float edge = radius * cos(0.5 * sector);
  edge += jag * (sin(angle * 5.0 + phase) + 0.45 * sin(angle * 9.0 - phase * 1.7));
  return dot(p, vec2(cos(local), sin(local))) - edge;
}

float crumbMask(vec2 p) {
  return coverage(jaggedPolygon(p, 0.79, 7.0, vSeed * 31.0, 0.065));
}

float fleckMask(vec2 p) {
  float d = jaggedPolygon(p, 0.72, 5.0, vSeed * 23.0, 0.045);
  return coverage(d);
}

float sparkleMask(vec2 p, out float radius) {
  radius = length(p);
  float angle = atan(p.y, p.x + 0.0000001);
  float sector = PI * 0.25;
  float t = mod(angle + PI * 0.125, sector) / sector;
  float profile = t < 0.5 ? t * 2.0 : (1.0 - t) * 2.0;
  float outer = 0.94 + 0.035 * sin(vSeed * 37.0);
  float inner = 0.19 + 0.035 * sin(vSeed * 19.0);
  float boundary = mix(outer, inner, profile);
  return coverage(radius - boundary) * smoothstep(0.98, 0.72, radius);
}

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  p.y = -p.y;
  p = mat2(vRotation.x, -vRotation.y, vRotation.y, vRotation.x) * p;

  vec3 color = vColor.rgb;
  float alpha = vColor.a;

  if (vType == 0) {
    // Papery roasted skin: dark charred rim, tan fibers, tiny brittle highlights.
    float mask = crumbMask(p);
    float grain = hash21(floor((p + 1.0) * 31.0) + vSeed * 53.0);
    float charEdge = smoothstep(0.30, 0.82, length(p) + (grain - 0.5) * 0.12);
    color = mix(vColor.rgb * 1.16, vColor.rgb * 0.30, charEdge * 0.82);
    color *= 0.84 + grain * 0.30;
    float fiber = smoothstep(0.82, 0.98, sin((p.x * 18.0 + p.y * 27.0) + vSeed * 41.0) * 0.5 + 0.5);
    color += vColor.rgb * fiber * 0.10;
    alpha *= mask;
  } else if (vType == 1) {
    // Warm four-point hearth-ember star with a crisp core and a faint halo.
    float radius;
    float mask = sparkleMask(p, radius);
    float core = exp(-radius * 8.5);
    float twinkle = 0.74 + 0.26 * sin(uTime * (4.2 + vSeed * 3.8) + vSeed * 47.0);
    color = mix(vColor.rgb, vec3(1.0, 0.95, 0.74), core * 0.90);
    color += vec3(1.0, 0.62, 0.16) * core * 0.24;
    float halo = exp(-radius * 4.2) * 0.11;
    alpha *= max(mask, halo) * twinkle;
  } else {
    // Faceted salt/moisture/chili fleck with a moving wet glint.
    float mask = fleckMask(p);
    float facet = 0.5 + 0.5 * sin(dot(p, vec2(7.0, 11.0)) + vSeed * 29.0);
    vec2 glintDelta = p - vec2(-0.18, 0.22);
    float glint = exp(-dot(glintDelta, glintDelta) * 20.0);
    float shimmer = 0.90 + 0.10 * sin(uTime * 3.4 + vSeed * 61.0);
    color = vColor.rgb * (0.72 + facet * 0.42) * shimmer;
    color += vec3(1.0, 0.94, 0.78) * glint * 0.82;
    alpha *= mask;
  }

  alpha = clamp(alpha, 0.0, 1.0);
  if (alpha < 0.004) discard;
  fragColor = vec4(min(color, vec3(1.0)), alpha);
}
`;

function makeStateArrays() {
  return {
    positions: new Float32Array(CAPACITY * 3),
    velocities: new Float32Array(CAPACITY * 3),
    colors: new Float32Array(CAPACITY * 4),
    sizes: new Float32Array(CAPACITY),
    ages: new Float32Array(CAPACITY),
    lifetimes: new Float32Array(CAPACITY),
    types: new Float32Array(CAPACITY),
    rotations: new Float32Array(CAPACITY),
    spins: new Float32Array(CAPACITY),
    seeds: new Float32Array(CAPACITY),
    gravity: new Float32Array(CAPACITY),
    drag: new Float32Array(CAPACITY),
    bounce: new Float32Array(CAPACITY),
    grounded: new Uint8Array(CAPACITY),
  };
}

function random(fx) {
  let x = fx.rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  fx.rngState = x | 0;
  return (x >>> 0) / 4294967296;
}

function randomRange(fx, lo, hi) {
  return lo + (hi - lo) * random(fx);
}

function spawnParticle(
  fx,
  px, py, pz,
  vx, vy, vz,
  r, g, b, a,
  size, life, type,
  gravity, drag, bounce,
) {
  let i;
  if (fx.activeCount < CAPACITY) {
    i = fx.activeCount++;
  } else {
    i = fx.recycleCursor;
    fx.recycleCursor = (fx.recycleCursor + 1) & (CAPACITY - 1);
  }

  const p = i * 3;
  fx.positions[p] = px;
  fx.positions[p + 1] = py;
  fx.positions[p + 2] = pz;
  fx.velocities[p] = vx;
  fx.velocities[p + 1] = vy;
  fx.velocities[p + 2] = vz;

  const c = i * 4;
  fx.colors[c] = r;
  fx.colors[c + 1] = g;
  fx.colors[c + 2] = b;
  fx.colors[c + 3] = a;

  fx.sizes[i] = size;
  fx.ages[i] = 0;
  fx.lifetimes[i] = life;
  fx.types[i] = type;
  fx.rotations[i] = randomRange(fx, 0, TAU);
  fx.spins[i] = randomRange(fx, -7.5, 7.5);
  fx.seeds[i] = random(fx);
  fx.gravity[i] = gravity;
  fx.drag[i] = drag;
  fx.bounce[i] = bounce;
  fx.grounded[i] = 0;
}

function copyParticle(fx, dst, src) {
  const d3 = dst * 3;
  const s3 = src * 3;
  fx.positions[d3] = fx.positions[s3];
  fx.positions[d3 + 1] = fx.positions[s3 + 1];
  fx.positions[d3 + 2] = fx.positions[s3 + 2];
  fx.velocities[d3] = fx.velocities[s3];
  fx.velocities[d3 + 1] = fx.velocities[s3 + 1];
  fx.velocities[d3 + 2] = fx.velocities[s3 + 2];

  const d4 = dst * 4;
  const s4 = src * 4;
  fx.colors[d4] = fx.colors[s4];
  fx.colors[d4 + 1] = fx.colors[s4 + 1];
  fx.colors[d4 + 2] = fx.colors[s4 + 2];
  fx.colors[d4 + 3] = fx.colors[s4 + 3];

  fx.sizes[dst] = fx.sizes[src];
  fx.ages[dst] = fx.ages[src];
  fx.lifetimes[dst] = fx.lifetimes[src];
  fx.types[dst] = fx.types[src];
  fx.rotations[dst] = fx.rotations[src];
  fx.spins[dst] = fx.spins[src];
  fx.seeds[dst] = fx.seeds[src];
  fx.gravity[dst] = fx.gravity[src];
  fx.drag[dst] = fx.drag[src];
  fx.bounce[dst] = fx.bounce[src];
  fx.grounded[dst] = fx.grounded[src];
}

function finiteCount(count, fallback) {
  return Number.isFinite(count) ? Math.max(0, Math.min(CAPACITY, Math.floor(count))) : fallback;
}

export function createFxParticles(gl) {
  if (!gl) throw new Error('createFxParticles requires a WebGL2 context');
  if (typeof WebGL2RenderingContext !== 'undefined' && !(gl instanceof WebGL2RenderingContext)) {
    throw new Error('createFxParticles requires a WebGL2 context');
  }

  const program = compileProgram(gl, PARTICLE_VERTEX_SHADER, PARTICLE_FRAGMENT_SHADER, 'fx-particles');
  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  if (!vao || !buffer) throw new Error('Unable to allocate particle GPU buffers');

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, CAPACITY * STRIDE * Float32Array.BYTES_PER_ELEMENT, gl.DYNAMIC_DRAW);

  const strideBytes = STRIDE * Float32Array.BYTES_PER_ELEMENT;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, strideBytes, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, strideBytes, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, strideBytes, 7 * 4);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, strideBytes, 8 * 4);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 1, gl.FLOAT, false, strideBytes, 9 * 4);
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 1, gl.FLOAT, false, strideBytes, 10 * 4);

  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  return {
    gl,
    program,
    vao,
    buffer,
    uniforms: {
      viewProj: gl.getUniformLocation(program, 'uViewProj'),
      pointScale: gl.getUniformLocation(program, 'uPointScale'),
      time: gl.getUniformLocation(program, 'uTime'),
    },
    gpuData: new Float32Array(CAPACITY * STRIDE),
    activeCount: 0,
    recycleCursor: 0,
    rngState: 0x9e3779b9,
    ...makeStateArrays(),
  };
}

export function emitPeelCrumbs(fx, worldPos, normal, varietyIdx, count = 6) {
  if (!fx || !worldPos || !normal) return;
  const amount = finiteCount(count, 6);
  if (amount === 0) return;

  let nx = Number(normal[0]) || 0;
  let ny = Number(normal[1]) || 0;
  let nz = Number(normal[2]) || 0;
  const normalLength = Math.hypot(nx, ny, nz);
  if (normalLength < 1e-6) {
    nx = 0; ny = 1; nz = 0;
  } else {
    nx /= normalLength; ny /= normalLength; nz /= normalLength;
  }

  let tx = 1, ty = 0, tz = 0;
  const horizontalLength = Math.hypot(nx, nz);
  if (horizontalLength > 1e-6) {
    tx = nz / horizontalLength;
    tz = -nx / horizontalLength;
  }

  const variety = VARIETIES[varietyIdx] || VARIETIES[0];
  const dark = variety.skinDark;
  const light = variety.skinLight;
  const inner = variety.skinInner;
  const charChance = Math.min(0.72, Math.max(0.08, variety.charAmount * 0.72));

  for (let n = 0; n < amount; n++) {
    const seamOffset = randomRange(fx, -0.028, 0.028);
    const pop = randomRange(fx, 0.32, 0.78);
    const sideways = randomRange(fx, -0.42, 0.42);
    const lift = randomRange(fx, 0.10, 0.34);
    const px = worldPos[0] + tx * seamOffset + nx * randomRange(fx, 0.0, 0.014);
    const py = worldPos[1] + ty * seamOffset + ny * randomRange(fx, 0.0, 0.014);
    const pz = worldPos[2] + tz * seamOffset + nz * randomRange(fx, 0.0, 0.014);

    let r, g, b;
    if (random(fx) < charChance) {
      const shade = randomRange(fx, 0.72, 1.18);
      r = dark[0] * shade;
      g = dark[1] * shade;
      b = dark[2] * shade;
    } else {
      const tan = randomRange(fx, 0.18, 0.68);
      r = light[0] + (inner[0] - light[0]) * tan;
      g = light[1] + (inner[1] - light[1]) * tan;
      b = light[2] + (inner[2] - light[2]) * tan;
    }

    spawnParticle(
      fx,
      px, py, pz,
      nx * pop + tx * sideways,
      ny * pop + lift,
      nz * pop + tz * sideways,
      r, g, b, randomRange(fx, 0.88, 1.0),
      randomRange(fx, 0.018, 0.038),
      randomRange(fx, 1.25, 2.15),
      0,
      randomRange(fx, -5.2, -4.1),
      randomRange(fx, 0.10, 0.24),
      randomRange(fx, 0.20, 0.38),
    );
  }
}

export function emitToppingBurst(fx, worldPos, toppingIdx, count = 14) {
  if (!fx || !worldPos) return;
  const amount = finiteCount(count, 14);
  if (amount === 0) return;

  const idx = Number.isFinite(toppingIdx) ? Math.max(0, Math.min(TOPPINGS.length - 1, Math.floor(toppingIdx))) : 0;
  const topping = TOPPINGS[idx];

  for (let n = 0; n < amount; n++) {
    const angle = randomRange(fx, 0, TAU);
    const radial = randomRange(fx, 0.28, 0.78);
    const radius = randomRange(fx, 0.012, 0.085);
    const px = worldPos[0] + Math.cos(angle) * radius;
    const py = worldPos[1] + randomRange(fx, -0.015, 0.045);
    const pz = worldPos[2] + Math.sin(angle) * radius;

    let type = 2;
    let r = topping.color[0];
    let g = topping.color[1];
    let b = topping.color[2];

    switch (idx) {
      case 0: // butter: buttery wet flecks with occasional golden sparks
        if (random(fx) < 0.18) type = 1;
        r = type === 1 ? 1.0 : 0.98;
        g = type === 1 ? 0.72 : 0.84;
        b = type === 1 ? 0.20 : 0.40;
        break;
      case 1: // cheese: warm golden shreds
        r = 1.0; g = 0.66; b = 0.13;
        break;
      case 2: // bacon: crisp reddish bits, a few charred crumbs
        if (random(fx) < 0.28) type = 0;
        r = type === 0 ? 0.34 : 0.64;
        g = type === 0 ? 0.10 : 0.20;
        b = type === 0 ? 0.055 : 0.10;
        break;
      case 3: // sour cream: soft ivory flakes
        r = 0.97; g = 0.96; b = 0.91;
        break;
      case 4: // salt & pepper: alternating white crystals and dark peppercorns
        if ((n & 1) === 0) {
          r = 0.96; g = 0.95; b = 0.90;
        } else {
          r = 0.12; g = 0.095; b = 0.07;
        }
        break;
      case 5: // chili: terracotta dust
        r = 0.82; g = 0.20; b = 0.065;
        break;
      case 6: // ketchup: glossy red droplets
        r = 0.76; g = 0.065; b = 0.038;
        break;
      case 7: // caviar: dark glossy beads plus golden sparkles
        if (random(fx) < 0.62) {
          type = 1;
          r = 1.0; g = 0.70; b = 0.18;
        } else {
          r = 0.075; g = 0.078; b = 0.095;
        }
        break;
    }

    const isSparkle = type === 1;
    spawnParticle(
      fx,
      px, py, pz,
      Math.cos(angle) * radial + randomRange(fx, -0.08, 0.08),
      randomRange(fx, 0.38, 0.94),
      Math.sin(angle) * radial + randomRange(fx, -0.08, 0.08),
      r, g, b, randomRange(fx, 0.82, 1.0),
      isSparkle ? randomRange(fx, 0.038, 0.072) : randomRange(fx, 0.014, 0.032),
      isSparkle ? randomRange(fx, 0.70, 1.25) : randomRange(fx, 0.85, 1.55),
      type,
      isSparkle ? randomRange(fx, -0.18, 0.02) : randomRange(fx, -4.0, -3.0),
      randomRange(fx, 0.14, 0.30),
      isSparkle ? 0.0 : randomRange(fx, 0.12, 0.26),
    );
  }
}

export function emitCompleteCelebration(fx, centerWorld = DEFAULT_CELEBRATION_CENTER) {
  if (!fx || !centerWorld) return;

  for (let n = 0; n < 36; n++) {
    const angle = randomRange(fx, 0, TAU);
    const radius = Math.sqrt(random(fx)) * randomRange(fx, 0.28, 0.58);
    const outward = randomRange(fx, 0.08, 0.30);
    const warmth = random(fx);

    spawnParticle(
      fx,
      centerWorld[0] + Math.cos(angle) * radius,
      centerWorld[1] + randomRange(fx, -0.08, 0.18),
      centerWorld[2] + Math.sin(angle) * radius,
      Math.cos(angle) * outward + randomRange(fx, -0.045, 0.045),
      randomRange(fx, 0.28, 0.62),
      Math.sin(angle) * outward + randomRange(fx, -0.045, 0.045),
      1.0,
      randomRange(fx, 0.54, 0.78),
      randomRange(fx, 0.12, 0.30 + warmth * 0.08),
      randomRange(fx, 0.88, 1.0),
      randomRange(fx, 0.052, 0.105),
      randomRange(fx, 2.0, 3.6),
      1,
      randomRange(fx, -0.24, -0.08),
      randomRange(fx, 0.28, 0.56),
      0.0,
    );
  }
}

export function resetFx(fx) {
  if (!fx) return;
  fx.activeCount = 0;
  fx.recycleCursor = 0;
  fx.rngState = 0x9e3779b9;
}

export function stepFx(fx, dt) {
  if (!fx || !Number.isFinite(dt) || dt <= 0) return;
  const h = Math.min(dt, 0.05);

  for (let i = fx.activeCount - 1; i >= 0; i--) {
    fx.ages[i] += h;
    if (fx.ages[i] >= fx.lifetimes[i]) {
      const last = --fx.activeCount;
      if (i !== last) copyParticle(fx, i, last);
      continue;
    }

    const p = i * 3;
    const drag = 1.0 / (1.0 + fx.drag[i] * h);
    fx.spins[i] *= 1.0 / (1.0 + fx.drag[i] * 0.45 * h);
    fx.rotations[i] += fx.spins[i] * h;

    if (fx.grounded[i]) {
      const groundDrag = 1.0 / (1.0 + 5.5 * h);
      fx.velocities[p] *= groundDrag;
      fx.velocities[p + 2] *= groundDrag;
      fx.positions[p] += fx.velocities[p] * h;
      fx.positions[p + 2] += fx.velocities[p + 2] * h;
      fx.positions[p + 1] = TABLE_Y + Math.min(0.022, fx.sizes[i] * 0.48);
      continue;
    }

    fx.velocities[p] *= drag;
    fx.velocities[p + 1] = (fx.velocities[p + 1] + fx.gravity[i] * h) * drag;
    fx.velocities[p + 2] *= drag;

    fx.positions[p] += fx.velocities[p] * h;
    fx.positions[p + 1] += fx.velocities[p + 1] * h;
    fx.positions[p + 2] += fx.velocities[p + 2] * h;

    const restHeight = Math.min(0.022, fx.sizes[i] * 0.48);
    if (fx.positions[p + 1] <= TABLE_Y + restHeight && fx.velocities[p + 1] < 0) {
      fx.positions[p + 1] = TABLE_Y + restHeight;
      const impact = -fx.velocities[p + 1];
      if (impact > 0.34 && fx.bounce[i] > 0.01) {
        fx.velocities[p + 1] = impact * fx.bounce[i];
        fx.velocities[p] *= 0.70;
        fx.velocities[p + 2] *= 0.70;
      } else {
        fx.velocities[p + 1] = 0;
        fx.velocities[p] *= 0.82;
        fx.velocities[p + 2] *= 0.82;
        fx.grounded[i] = 1;
      }
    }
  }
}

export function drawFx(gl, fx, cam, time) {
  if (!gl || !fx || !cam || !cam.viewProj || fx.activeCount <= 0) return;

  const count = fx.activeCount;
  const data = fx.gpuData;

  for (let i = 0; i < count; i++) {
    const src3 = i * 3;
    const src4 = i * 4;
    const dst = i * STRIDE;

    data[dst] = fx.positions[src3];
    data[dst + 1] = fx.positions[src3 + 1];
    data[dst + 2] = fx.positions[src3 + 2];
    data[dst + 3] = fx.colors[src4];
    data[dst + 4] = fx.colors[src4 + 1];
    data[dst + 5] = fx.colors[src4 + 2];

    const t = fx.ages[i] / fx.lifetimes[i];
    const type = fx.types[i];
    const fadeIn = type === 1 ? Math.min(1.0, t / 0.055) : Math.min(1.0, t / 0.09);
    const fadeStart = type === 1 ? 0.28 : type === 0 ? 0.62 : 0.52;
    let fadeOut = 1.0;
    if (t > fadeStart) {
      const remaining = 1.0 - (t - fadeStart) / (1.0 - fadeStart);
      fadeOut = remaining * remaining;
    }
    data[dst + 6] = fx.colors[src4 + 3] * fadeIn * fadeOut;

    let sizeScale;
    if (type === 1) {
      const grow = 0.62 + 0.53 * Math.sin(Math.min(1.0, t * 5.0) * Math.PI * 0.5);
      sizeScale = grow * (1.0 - 0.34 * t);
    } else if (type === 0) {
      sizeScale = 1.0 - 0.16 * t;
    } else {
      sizeScale = (0.82 + 0.23 * Math.sin(t * Math.PI)) * (1.0 - 0.14 * t);
    }
    data[dst + 7] = fx.sizes[i] * sizeScale;
    data[dst + 8] = type;
    data[dst + 9] = fx.rotations[i];
    data[dst + 10] = fx.seeds[i];
  }

  const height = gl.drawingBufferHeight || (gl.canvas && gl.canvas.height) || 1;
  const projectionScale = cam.proj ? cam.proj[5] : 1.65;
  const pointScale = height * projectionScale * 0.5;
  const shaderTime = Number.isFinite(time) ? time : 0;

  gl.useProgram(fx.program);
  gl.bindVertexArray(fx.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, fx.buffer);
  gl.uniformMatrix4fv(fx.uniforms.viewProj, false, cam.viewProj);
  gl.uniform1f(fx.uniforms.pointScale, pointScale);
  gl.uniform1f(fx.uniforms.time, shaderTime);

  gl.depthMask(false);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * STRIDE);
  gl.drawArrays(gl.POINTS, 0, count);

  gl.depthMask(true);
  gl.disable(gl.BLEND);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  gl.bindVertexArray(null);
}
