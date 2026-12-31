// Procedural, potato-local WebGL2 toppings for Peel the Potato.
// All geometry is generated in potato space, so every topping follows rotMat.
// Zero external assets: shaders, meshes, and canvas icons are generated here.

import {
  clamp,
  lerp,
  m4,
  mulberry32,
  smoothstep,
  v3,
  compileProgram,
} from './math3d.js';
import { SUN_DIR, TOPPINGS } from './contract.js';

const VERTEX_FLOATS = 16;
const VERTEX_STRIDE = VERTEX_FLOATS * 4;
const MAX_LAYERS_PER_TOPPING = 2;
const DROP_DURATION = 0.42;

const rendererCache = new WeakMap();

// [roughness, clearcoat, metallic, alpha, materialId]
const MATERIAL = {
  butter: [0.16, 0.72, 0.0, 1.0, 0],
  butterPuddle: [0.028, 1.0, 0.0, 0.78, 1],
  cheese: [0.14, 0.96, 0.0, 1.0, 2],
  bacon: [0.3, 0.34, 0.0, 1.0, 3],
  cream: [0.34, 0.34, 0.0, 1.0, 4],
  chive: [0.3, 0.2, 0.0, 1.0, 5],
  pepper: [0.84, 0.0, 0.0, 1.0, 6],
  salt: [0.055, 0.42, 0.0, 0.9, 7],
  chili: [0.56, 0.04, 0.0, 1.0, 8],
  seed: [0.4, 0.08, 0.0, 1.0, 9],
  ketchup: [0.055, 1.0, 0.0, 1.0, 10],
  caviar: [0.055, 1.0, 0.0, 1.0, 11],
  gold: [0.1, 0.65, 1.0, 1.0, 12],
};

const TOPPING_RECIPES = [
  { name: 'Butter pat', drop: 0.34, melt: 1.35 },
  { name: 'Melted cheese', drop: 0.24, melt: 1.8 },
  { name: 'Crispy bacon', drop: 0.3, melt: 0 },
  { name: 'Sour cream & chives', drop: 0.3, melt: 0 },
  { name: 'Sea salt & pepper', drop: 0.26, melt: 0 },
  { name: 'Cumin & chili', drop: 0.25, melt: 0 },
  { name: 'Ketchup swirl', drop: 0.22, melt: 0 },
  { name: 'Luxury caviar', drop: 0.24, melt: 0 },
];

// Curated crown placements keep the two tall mounds apart and frame the
// smaller garnishes around them instead of collapsing everything onto one spot.
const TOPPING_PLACEMENT = [
  [-0.255, 0.055], // butter: left-center
  [0.0, 0.0],      // cheese: front/back ribbons span the crown
  [0.25, -0.1],    // bacon: near-right shoulder
  [0.245, 0.055],  // sour cream: right-center
  [-0.25, -0.1],   // salt and pepper: near-left shoulder
  [0.0, 0.12],     // chili: rear-center framing
  [0.0, -0.1],     // ketchup: graceful front arc
  [-0.02, -0.11],  // caviar: small near-center jewel cluster
];

const VERTEX_SHADER = `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 a_position;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec3 a_color;
layout(location = 3) in vec4 a_material;
layout(location = 4) in vec3 a_aux;

uniform mat4 u_viewProj;
uniform mat4 u_rot;
uniform vec3 u_anchor;
uniform vec3 u_normalAxis;
uniform float u_animT;
uniform float u_dropHeight;
uniform float u_melt;

out vec3 v_world;
out vec3 v_normal;
out vec3 v_local;
out vec3 v_color;
out vec4 v_material;
out vec3 v_aux;

void main() {
  float delay = a_aux.y * 0.16;
  float t = clamp((u_animT - delay) / max(1.0 - delay, 0.001), 0.0, 1.0);
  float settle = (1.0 - t) * (1.0 - t) * u_dropHeight;
  settle += sin(t * 3.14159265 * 3.0) * 0.028 * (1.0 - t) * (u_dropHeight / 0.3);
  float pop = 1.0 + 0.065 * sin(t * 3.14159265) * (1.0 - t);

  vec3 rel = a_position - u_anchor;
  float axial = dot(rel, u_normalAxis);
  vec3 planar = rel - u_normalAxis * axial;
  float melt = clamp(u_melt, 0.0, 1.0);
  float meltWeight = a_aux.x;
  planar *= pop * (1.0 + melt * meltWeight * 0.3);
  axial *= pop * (1.0 - melt * meltWeight * 0.26) - melt * meltWeight * 0.012;

  vec3 p = u_anchor + planar + u_normalAxis * (axial + settle);
  vec4 world = u_rot * vec4(p, 1.0);
  v_world = world.xyz;
  v_local = a_position;
  v_normal = normalize(mat3(u_rot) * a_normal);
  v_color = a_color;
  v_material = a_material;
  v_aux = a_aux;
  gl_Position = u_viewProj * world;
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

in vec3 v_world;
in vec3 v_normal;
in vec3 v_local;
in vec3 v_color;
in vec4 v_material;
in vec3 v_aux;

uniform vec3 u_eye;
uniform vec3 u_sunDir;
uniform float u_time;
uniform float u_animT;
uniform float u_melt;

out vec4 fragColor;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i);
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}

float fbm3(vec3 p) {
  float sum = 0.0;
  float amp = 0.55;
  for (int i = 0; i < 3; i++) {
    sum += noise3(p) * amp;
    p = p * 2.07 + vec3(13.1, 7.7, 19.3);
    amp *= 0.48;
  }
  return sum / 0.9592;
}

vec3 srgbToLinear(vec3 color) {
  return mix(
    color / 12.92,
    pow((color + 0.055) / 1.055, vec3(2.4)),
    step(vec3(0.04045), color)
  );
}

vec3 acesFilmic(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float distributionGGX(vec3 N, vec3 H, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float ndh = max(dot(N, H), 0.0);
  float d = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / max(3.14159265 * d * d, 0.0001);
}

float geometrySchlick(float nv, float rough) {
  float r = rough + 1.0;
  float k = (r * r) / 8.0;
  return nv / max(nv * (1.0 - k) + k, 0.0001);
}

vec3 fresnelSchlick(float cosTheta, vec3 f0) {
  return f0 + (1.0 - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 perturbNormal(vec3 surfPos, vec3 surfNorm, float height, float strength) {
  vec3 sigmaX = dFdx(surfPos);
  vec3 sigmaY = dFdy(surfPos);
  vec3 r1 = cross(sigmaY, surfNorm);
  vec3 r2 = cross(surfNorm, sigmaX);
  float det = dot(sigmaX, r1);
  vec3 grad = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
  vec3 bumped = abs(det) * surfNorm - strength * grad;
  return length(bumped) > 1e-8 ? normalize(bumped) : surfNorm;
}

void main() {
  vec3 N = normalize(v_normal);
  vec3 V = normalize(u_eye - v_world);
  vec3 L = normalize(u_sunDir);
  vec3 H = normalize(V + L);

  float materialId = floor(v_aux.z + 0.5);
  float melt = clamp(u_melt, 0.0, 1.0);
  float animT = clamp(u_animT, 0.0, 1.0);
  float rough = clamp(v_material.x, 0.04, 0.95);
  float coat = clamp(v_material.y, 0.0, 1.0);
  float metal = clamp(v_material.z, 0.0, 1.0);
  float alpha = clamp(v_material.w, 0.0, 1.0);
  float microStrength = 0.025;
  float transmission = 0.0;
  float velvet = 0.0;
  float sparkle = 0.0;
  float wetness = 0.0;

  float grain = noise3(v_local * 180.0);
  vec3 base = srgbToLinear(clamp(v_color, vec3(0.0), vec3(1.0)));
  // Fine color grain belongs only on crusts, pepper, and chili. Creamy and
  // glossy toppings keep clean, appetizing color and rely on their normals.
  float textured = step(2.5, materialId) * (1.0 - step(3.5, materialId))
    + step(5.5, materialId) * (1.0 - step(6.5, materialId))
    + step(7.5, materialId) * (1.0 - step(9.5, materialId));
  base *= mix(1.0, 0.962 + grain * 0.076, clamp(textured, 0.0, 1.0));

  if (materialId < 0.5) {
    // Warm butterfat: a soft waxy core under a tightening glossy skin.
    float meltT = smoothstep(0.0, 1.0, melt);
    float dropWarmth = sin(animT * 3.14159265);
    base = mix(base, srgbToLinear(vec3(1.0, 240.0 / 255.0, 160.0 / 255.0)), 0.92);
    rough = mix(0.19, 0.065, meltT);
    coat = mix(0.62, 1.0, meltT);
    base = mix(base, srgbToLinear(vec3(1.0, 0.80, 0.38)), 0.06);
    float backlight = pow(max(dot(-N, L), 0.0), 1.35);
    float forward = pow(max(dot(V, -L), 0.0), 2.0);
    transmission = (0.14 + 0.46 * backlight + 0.22 * forward)
      * (0.55 + 0.45 * meltT) + dropWarmth * 0.06;
    microStrength = 0.0;
  } else if (materialId < 1.5) {
    // The melted puddle is a clean, transparent sheet of golden butterfat.
    base = mix(base, srgbToLinear(vec3(1.0, 216.0 / 255.0, 90.0 / 255.0)), 0.96);
    rough = 0.028;
    coat = 1.0;
    wetness = 1.0;
    alpha *= mix(0.48, 0.96, melt);
    microStrength = 0.0;
  } else if (materialId < 2.5) {
    // Silky melted cheddar: clean gold gradients, no toasted stucco noise.
    base = mix(base, srgbToLinear(vec3(1.0, 190.0 / 255.0, 46.0 / 255.0)), 0.90);
    base = mix(base, srgbToLinear(vec3(1.0, 158.0 / 255.0, 24.0 / 255.0)), 0.16);
    rough = mix(0.11, 0.17, melt);
    coat = 0.96;
    wetness = 0.65;
    microStrength = 0.0;
  } else if (materialId < 3.5) {
    // Ruby-brown crust, ivory fat flecks, and a thin film of warm grease.
    float fatNoise = noise3(v_local * 105.0 + vec3(9.2, 2.4, 5.8));
    float fat = smoothstep(0.70, 0.90, fatNoise + 0.08 * sin(v_local.x * 61.0 + v_local.z * 43.0));
    float caramel = smoothstep(0.56, 0.82, fbm3(v_local * 17.0 + vec3(3.8, 6.1, 1.9)));
    base = mix(base, srgbToLinear(vec3(0.98, 0.87, 0.67)), fat * 0.52);
    base = mix(base, srgbToLinear(vec3(0.12, 0.006, 0.002)), caramel * 0.42);
    base *= 0.90 + noise3(v_local * 52.0) * 0.16;
    rough = mix(0.20, 0.36, caramel) + fat * 0.04;
    coat = 0.50;
    sparkle = smoothstep(0.90, 0.99, noise3(v_local * 150.0 + vec3(4.4, 8.8, 2.1))) * 0.10;
    microStrength = 0.042;
  } else if (materialId < 4.5) {
    // Pure velvety sour cream with a broad, silky sheen and no grey speckle.
    base = mix(base, srgbToLinear(vec3(1.0, 253.0 / 255.0, 248.0 / 255.0)), 0.98);
    rough = 0.34;
    coat = 0.34;
    velvet = 0.025;
    microStrength = 0.0;
  } else if (materialId < 5.5) {
    // Fresh chives stay vividly green and slightly translucent at the rims.
    base = mix(base, srgbToLinear(vec3(0.020, 0.72, 0.035)), 0.48);
    rough = 0.28;
    coat = 0.18;
    transmission = 0.45;
    microStrength = 0.006;
  } else if (materialId < 6.5) {
    // Cracked pepper is deliberately matte, dry, and irregular.
    base *= 0.45 + noise3(v_local * 95.0) * 0.34;
    rough = 0.92;
    coat = 0.0;
    microStrength = 0.090;
  } else if (materialId < 7.5) {
    // Sea-salt facets throw sparse, sharp crystalline glints.
    rough = 0.035;
    coat = 0.70;
    alpha = 0.94;
    sparkle = smoothstep(0.82, 0.98, hash31(floor(v_local * 420.0))) * (0.65 + grain * 0.35);
    microStrength = 0.002;
  } else if (materialId < 8.5) {
    rough = 0.60;
    coat = 0.04;
    microStrength = 0.05;
  } else if (materialId < 9.5) {
    rough = 0.42;
    coat = 0.08;
    microStrength = 0.028;
  } else if (materialId < 10.5) {
    // Ketchup behaves like a thick dyed syrup with a wet Fresnel coat.
    base = mix(base, srgbToLinear(vec3(0.88, 0.035, 0.012)), 0.45);
    rough = 0.055;
    coat = 1.0;
    wetness = 1.0;
    microStrength = 0.0;
  } else if (materialId < 11.5) {
    // Each caviar pearl keeps its own dark gleam and pearlescent micro-glint.
    base = mix(base, srgbToLinear(vec3(0.018, 0.016, 0.014)), 0.40);
    rough = 0.055;
    coat = 1.0;
    wetness = 1.0;
    sparkle = smoothstep(0.74, 0.96, hash31(floor(v_local * 320.0))) * 0.75;
    microStrength = 0.0;
  } else if (materialId < 12.5) {
    // 24K leaf is metal, so its warm reflection shimmers instead of glowing.
    base = srgbToLinear(vec3(1.0, 0.68, 0.09));
    rough = 0.10;
    coat = 0.65;
    metal = 1.0;
    sparkle = 0.55 + 0.45 * sin(u_time * 2.4 + v_local.x * 41.0 + v_local.z * 29.0);
    microStrength = 0.0;
  }

  if (microStrength > 0.0001) {
    float microHeight = noise3(v_local * 145.0) * 0.62 + noise3(v_local * 310.0) * 0.38;
    N = normalize(perturbNormal(v_world, N, microHeight, microStrength));
  }

  float ndl = max(dot(N, L), 0.0);
  float wrap = clamp((dot(N, L) + 0.22) / 1.22, 0.0, 1.0);
  float ndv = max(dot(N, V), 0.001);
  float vdh = max(dot(V, H), 0.0);

  // Reference-matched golden-hour key (#fff0d4) and kraft-paper bounce (#c8a072).
  vec3 sunColor = srgbToLinear(vec3(1.0, 240.0 / 255.0, 212.0 / 255.0)) * 2.35;
  vec3 bounceColor = srgbToLinear(vec3(200.0 / 255.0, 160.0 / 255.0, 114.0 / 255.0));
  vec3 skyColor = mix(
    bounceColor * 0.32,
    srgbToLinear(vec3(0.55, 0.66, 0.82)) * 0.24,
    clamp(N.y * 0.5 + 0.5, 0.0, 1.0)
  );
  float ao = mix(0.70, 1.0, smoothstep(-0.18, 0.20, v_local.y));
  vec3 ambient = base * (bounceColor * 0.34 + skyColor * 0.36) * ao;
  vec3 diffuse = base * sunColor * (ndl * 0.82 + wrap * 0.18) * 0.44;
  vec3 fillL = normalize(vec3(0.65, 0.35, -0.7));
  diffuse += base * srgbToLinear(vec3(0.62, 0.72, 0.9)) * max(dot(N, fillL), 0.0) * 0.07;

  vec3 f0 = mix(vec3(0.04), base, metal);
  vec3 fresnel = fresnelSchlick(vdh, f0);
  float d = distributionGGX(N, H, rough);
  float g = geometrySchlick(ndv, rough) * geometrySchlick(max(ndl, 0.001), rough);
  vec3 specular = (d * g * fresnel) / max(4.0 * ndv * max(ndl, 0.001), 0.001);
  specular = min(specular, vec3(8.0)) * sunColor * ndl;

  float coatRough = mix(0.028, 0.080, smoothstep(0.06, 0.45, rough));
  float coatD = distributionGGX(N, H, coatRough);
  float coatG = geometrySchlick(ndv, coatRough) * geometrySchlick(max(ndl, 0.001), coatRough);
  float coatF = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  vec3 clearcoat = vec3(1.0, 0.94, 0.82) * coatD * coatG * coatF
    / max(4.0 * ndv * max(ndl, 0.001), 0.001);
  clearcoat = min(clearcoat, vec3(12.0)) * coat * ndl * 1.50;

  // A tiny procedural environment gives wet clearcoat and gold leaf a
  // believable reflected-paper glow without an external HDR asset.
  vec3 reflected = reflect(-V, N);
  vec3 environment = mix(
    bounceColor * 0.55,
    srgbToLinear(vec3(0.66, 0.75, 0.86)) * 0.42,
    clamp(reflected.y * 0.5 + 0.5, 0.0, 1.0)
  );
  float rim = pow(1.0 - ndv, 3.0);
  float wetFresnel = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  vec3 color = ambient + diffuse + specular + clearcoat;
  color += environment * wetFresnel * (0.035 + coat * 0.20 + metal * 0.32 + wetness * 0.08);
  color += bounceColor * rim * (0.045 + coat * 0.10);

  float backlight = pow(max(dot(-N, L), 0.0), 1.5);
  float forwardScatter = pow(max(dot(V, -L), 0.0), 3.0);
  vec3 scatterTint = mix(base, srgbToLinear(vec3(1.0, 0.48, 0.10)), 0.28);
  color += scatterTint * transmission * (0.12 + backlight * 0.58 + forwardScatter * 0.22);
  color += srgbToLinear(vec3(0.78, 0.86, 1.0)) * velvet * pow(1.0 - ndv, 2.0);

  // Sparse moving glints are reserved for crystal, caviar, grease, and gold leaf.
  float glint = pow(max(dot(reflect(-L, N), V), 0.0), 180.0);
  float shimmer = 0.65 + 0.35 * sin(u_time * 2.1 + v_local.x * 31.0 + v_local.z * 23.0);
  color += sunColor * glint * shimmer * sparkle * 0.55;
  if (materialId > 10.5 && materialId < 11.5) {
    color += vec3(0.090, 0.074, 0.054) * pow(1.0 - ndv, 3.0) * 0.34;
  }

  color *= ao;
  // Match the roasted potato's ACES fit and warm highlight roll-off, with
  // only a restrained display transfer to keep edible colors luminous.
  color = acesFilmic(max(color, vec3(0.0)) * 1.18);
  color = pow(color, vec3(0.92));
  color += (hash31(vec3(gl_FragCoord.xy, u_time)) - 0.5) / 255.0;
  fragColor = vec4(clamp(color, 0.0, 1.0), alpha);
}
`;

class MeshBuilder {
  constructor() {
    this.vertices = [];
    this.indices = [];
    this.ranges = [];
    this.currentRange = null;
  }

  begin(transparent = false) {
    this.currentRange = { start: this.indices.length, count: 0, transparent };
    this.ranges.push(this.currentRange);
  }

  end() {
    this.currentRange = null;
  }

  vertex(p, n, color, material, melt = 0, delay = 0) {
    const index = this.vertices.length / VERTEX_FLOATS;
    this.vertices.push(
      p[0], p[1], p[2],
      n[0], n[1], n[2],
      color[0], color[1], color[2],
      material[0], material[1], material[2], material[3],
      melt, delay, material[4] || 0,
    );
    return index;
  }

  triangle(a, b, c) {
    this.indices.push(a, b, c);
    if (this.currentRange) this.currentRange.count += 3;
  }

  quad(a, b, c, d) {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }
}

function mixColor(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function hash01(x, y = 0, z = 0) {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function frameFromNormal(normal, preferred = [1, 0, 0]) {
  const n = v3.norm(normal);
  let t = v3.sub(preferred, v3.scale(n, v3.dot(preferred, n)));
  if (v3.len(t) < 0.001) t = v3.sub([0, 0, 1], v3.scale(n, n[2]));
  t = v3.norm(t);
  const b = v3.norm(v3.cross(n, t));
  return { n, t, b };
}

function rotateFrame(frame, angle, tilt = 0) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = v3.norm(v3.add(v3.scale(frame.t, c), v3.scale(frame.b, s)));
  let n = v3.norm(v3.add(frame.n, v3.add(v3.scale(frame.t, tilt), v3.scale(frame.b, tilt * 0.45))));
  n = v3.norm(n);
  const b = v3.norm(v3.cross(n, t));
  return { n, t, b, origin: frame.origin };
}

function framePoint(frame, p) {
  return v3.add(frame.origin, v3.add(v3.scale(frame.t, p[0]), v3.add(v3.scale(frame.b, p[1]), v3.scale(frame.n, p[2]))));
}

function frameNormal(frame, n) {
  return v3.norm(v3.add(v3.scale(frame.t, n[0]), v3.add(v3.scale(frame.b, n[1]), v3.scale(frame.n, n[2]))));
}

function surfaceDirectionNear(frame, x, z) {
  const target = v3.add(frame.origin, v3.add(v3.scale(frame.t, x), v3.scale(frame.b, z)));
  return v3.len(target) > 0.001 ? v3.norm(target) : frame.n;
}

function addTriangle(builder, p0, p1, p2, color, material, options = {}) {
  const auto = v3.norm(v3.cross(v3.sub(p1, p0), v3.sub(p2, p0)));
  const normals = options.normals || [auto, auto, auto];
  const colors = options.colors || [color, color, color];
  const melt = options.melt || 0;
  const delay = options.delay || 0;
  const a = builder.vertex(p0, normals[0], colors[0], material, melt, delay);
  const b = builder.vertex(p1, normals[1], colors[1], material, melt, delay);
  const c = builder.vertex(p2, normals[2], colors[2], material, melt, delay);
  builder.triangle(a, b, c);
}

function addQuad(builder, p0, p1, p2, p3, color, material, options = {}) {
  const firstNormals = options.normals ? [options.normals[0], options.normals[1], options.normals[2]] : undefined;
  const secondNormals = options.normals ? [options.normals[0], options.normals[2], options.normals[3]] : undefined;
  addTriangle(builder, p0, p1, p2, color, material, { ...options, normals: firstNormals });
  addTriangle(builder, p0, p2, p3, color, material, { ...options, normals: secondNormals });
}

function addSphere(builder, frame, radii, color, material, segments = 12, rings = 8, options = {}) {
  const start = builder.vertices.length / VERTEX_FLOATS;
  const wobble = options.wobble || 0;
  const phase = options.phase || 0;
  for (let y = 0; y <= rings; y++) {
    const theta = (y / rings) * Math.PI;
    const sy = Math.cos(theta);
    const sr = Math.sin(theta);
    for (let x = 0; x <= segments; x++) {
      const phi = (x / segments) * Math.PI * 2;
      const sx = Math.cos(phi) * sr;
      const sz = Math.sin(phi) * sr;
      const bump = 1 + wobble * Math.sin(sx * 11 + sy * 7 + sz * 13 + phase);
      const unit = [sx, sy, sz];
      const p = framePoint(frame, [sx * radii[0] * bump, sy * radii[1] * bump, sz * radii[2] * bump]);
      const n = frameNormal(frame, v3.norm([sx / radii[0], sy / radii[1], sz / radii[2]]));
      const shade = options.colorFn ? options.colorFn(unit, x, y) : color;
      builder.vertex(p, n, shade, material, options.melt || 0, options.delay || 0);
    }
  }
  for (let y = 0; y < rings; y++) {
    for (let x = 0; x < segments; x++) {
      const a = start + y * (segments + 1) + x;
      const b = a + segments + 1;
      builder.quad(a, b, b + 1, a + 1);
    }
  }
}

function addTorus(builder, frame, majorRadius, minorRadius, color, material, segments = 16, sides = 6, options = {}) {
  const start = builder.vertices.length / VERTEX_FLOATS;
  for (let i = 0; i <= segments; i++) {
    const u = (i / segments) * Math.PI * 2;
    const cu = Math.cos(u);
    const su = Math.sin(u);
    for (let j = 0; j <= sides; j++) {
      const v = (j / sides) * Math.PI * 2;
      const cv = Math.cos(v);
      const sv = Math.sin(v);
      const radial = majorRadius + minorRadius * cv;
      const local = [radial * cu, radial * su, minorRadius * sv];
      const p = framePoint(frame, local);
      const n = frameNormal(frame, v3.norm([cv * cu, cv * su, sv]));
      builder.vertex(p, n, color, material, options.melt || 0, options.delay || 0);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < sides; j++) {
      const a = start + i * (sides + 1) + j;
      const b = a + sides + 1;
      builder.quad(a, b, b + 1, a + 1);
    }
  }
}

function addBeveledBox(builder, frame, half, bevel, colorFn, material, options = {}) {
  const inset = half.map((h) => Math.max(0.001, h - bevel));
  const emit = (p, n, color) => builder.vertex(framePoint(frame, p), frameNormal(frame, n), color, material, options.melt || 0, options.delay || 0);

  // Six broad faces, subdivided just enough to show bacon fat marbling.
  for (let axis = 0; axis < 3; axis++) {
    const b = (axis + 1) % 3;
    const c = (axis + 2) % 3;
    for (const sign of [-1, 1]) {
      const n = [0, 0, 0];
      n[axis] = sign;
      const divisions = options.faceDivisions || 3;
      for (let iy = 0; iy < divisions; iy++) {
        for (let ix = 0; ix < divisions; ix++) {
          const u0 = lerp(-inset[b], inset[b], ix / divisions);
          const u1 = lerp(-inset[b], inset[b], (ix + 1) / divisions);
          const v0 = lerp(-inset[c], inset[c], iy / divisions);
          const v1 = lerp(-inset[c], inset[c], (iy + 1) / divisions);
          const p00 = [0, 0, 0];
          const p10 = [0, 0, 0];
          const p11 = [0, 0, 0];
          const p01 = [0, 0, 0];
          p00[axis] = p10[axis] = p11[axis] = p01[axis] = sign * half[axis];
          p00[b] = u0; p10[b] = u1; p11[b] = u1; p01[b] = u0;
          p00[c] = v0; p10[c] = v0; p11[c] = v1; p01[c] = v1;
          const mid = [(p00[0] + p11[0]) * 0.5, (p00[1] + p11[1]) * 0.5, (p00[2] + p11[2]) * 0.5];
          const color = colorFn(mid, n);
          const a = emit(p00, n, color);
          const bb = emit(p10, n, color);
          const cc = emit(p11, n, color);
          const d = emit(p01, n, color);
          builder.quad(a, bb, cc, d);
        }
      }
    }
  }

  // Twelve soft chamfer strips.
  for (let axis = 0; axis < 3; axis++) {
    const b = (axis + 1) % 3;
    const c = (axis + 2) % 3;
    for (const sa of [-1, 1]) {
      for (const sb of [-1, 1]) {
        const p0 = [0, 0, 0];
        const p1 = [0, 0, 0];
        const p2 = [0, 0, 0];
        const p3 = [0, 0, 0];
        p0[axis] = p3[axis] = sa * half[axis];
        p1[axis] = p2[axis] = sa * inset[axis];
        p0[b] = p3[b] = sb * inset[b];
        p1[b] = p2[b] = sb * half[b];
        p0[c] = p1[c] = -inset[c];
        p2[c] = p3[c] = inset[c];
        const n = [0, 0, 0];
        n[axis] = sa;
        n[b] = sb;
        const normal = v3.norm(n);
        const mid = [(p0[0] + p2[0]) * 0.5, (p0[1] + p2[1]) * 0.5, (p0[2] + p2[2]) * 0.5];
        const color = colorFn(mid, normal);
        const a = emit(p0, normal, color);
        const bb = emit(p1, normal, color);
        const cc = emit(p2, normal, color);
        const d = emit(p3, normal, color);
        builder.quad(a, bb, cc, d);
      }
    }
  }

  // Eight tiny triangular corners complete the chamfer.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p0 = [sx * half[0], sy * inset[1], sz * inset[2]];
        const p1 = [sx * inset[0], sy * half[1], sz * inset[2]];
        const p2 = [sx * inset[0], sy * inset[1], sz * half[2]];
        const n = v3.norm([sx, sy, sz]);
        const mid = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3];
        const color = colorFn(mid, n);
        const a = emit(p0, n, color);
        const b = emit(p1, n, color);
        const c = emit(p2, n, color);
        builder.triangle(a, b, c);
      }
    }
  }
}

function sampleSurface(model, direction) {
  const dir = v3.norm(direction);
  let hit = null;
  try {
    if (model && typeof model.sampleSurfacePoint === 'function') hit = model.sampleSurfacePoint(dir);
    if ((!hit || !hit.localPos) && model && typeof model.surfaceSample === 'function') {
      const u = (Math.atan2(dir[2], dir[0]) / (Math.PI * 2) + 1) % 1;
      const v = Math.acos(clamp(dir[1], -1, 1)) / Math.PI;
      hit = model.surfaceSample(u, v);
    }
  } catch {
    hit = null;
  }
  if (hit && (hit.localPos || hit.pos) && (hit.localNormal || hit.normal)) {
    const localPos = hit.localPos || hit.pos;
    return { localPos, localNormal: v3.norm(hit.localNormal || hit.normal), u: hit.u, v: hit.v };
  }

  // Safe analytic fallback for lightweight integrations/tests.
  let radii = model && model.radii;
  if (!radii && model && model.bounds && model.bounds.min && model.bounds.max) {
    radii = [
      (model.bounds.max[0] - model.bounds.min[0]) * 0.5,
      (model.bounds.max[1] - model.bounds.min[1]) * 0.5,
      (model.bounds.max[2] - model.bounds.min[2]) * 0.5,
    ];
  }
  radii = radii || [1.65, 0.6, 0.68];
  const denom = Math.sqrt(
    (dir[0] * dir[0]) / (radii[0] * radii[0]) +
    (dir[1] * dir[1]) / (radii[1] * radii[1]) +
    (dir[2] * dir[2]) / (radii[2] * radii[2]),
  ) || 1;
  const localPos = v3.scale(dir, 1 / denom);
  const localNormal = v3.norm([
    localPos[0] / (radii[0] * radii[0]),
    localPos[1] / (radii[1] * radii[1]),
    localPos[2] / (radii[2] * radii[2]),
  ]);
  return { localPos, localNormal, u: 0, v: 0 };
}

function scatterOnDome(model, frame, count, radiusT, radiusB, rng) {
  const samples = [];
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = Math.sqrt(rng());
    const x = Math.cos(angle) * radiusT * radius;
    const z = Math.sin(angle) * radiusB * radius;
    const dir = surfaceDirectionNear(frame, x, z);
    const surface = sampleSurface(model, dir);
    const localFrame = frameFromNormal(surface.localNormal, frame.t);
    localFrame.origin = surface.localPos;
    samples.push({ ...surface, frame: localFrame, random: rng(), angle });
  }
  return samples;
}

function addPuddleRing(builder, model, frame, inner, outer, color, material, seed) {
  const rng = mulberry32(seed);
  const segments = 72;
  const wobble = Array.from({ length: segments }, () => 0.94 + rng() * 0.12);
  const rings = [];
  for (let r = 0; r < 2; r++) {
    const radius = r === 0 ? inner : outer;
    const ring = [];
    for (let i = 0; i <= segments; i++) {
      const index = i % segments;
      const a = (i / segments) * Math.PI * 2;
      const rr = radius * wobble[index];
      const dir = surfaceDirectionNear(frame, Math.cos(a) * rr, Math.sin(a) * rr * 0.82);
      const s = sampleSurface(model, dir);
      ring.push({ p: v3.add(s.localPos, v3.scale(s.localNormal, 0.009 + r * 0.001)), n: s.localNormal });
    }
    rings.push(ring);
  }
  for (let i = 0; i < segments; i++) {
    const a = rings[0][i];
    const b = rings[0][i + 1];
    const c = rings[1][i + 1];
    const d = rings[1][i];
    const shade = mixColor(color, [1.0, 0.78, 0.25], 0.08 + 0.08 * Math.sin(i * 0.7));
    addQuad(builder, a.p, b.p, c.p, d.p, shade, material, { normals: [a.n, b.n, c.n, d.n], melt: 1 });
  }
}

function addSurfaceRibbon(builder, model, frame, path, width, thickness, color, material, options = {}) {
  const sides = options.sides || 8;
  const rings = [];
  for (let i = 0; i < path.length; i++) {
    const item = path[i];
    const s = sampleSurface(model, item.dir);
    const prev = path[Math.max(0, i - 1)].dir;
    const next = path[Math.min(path.length - 1, i + 1)].dir;
    const tangent = v3.norm(v3.sub(next, prev));
    let side = v3.cross(tangent, s.localNormal);
    if (v3.len(side) < 0.001) side = frame.b;
    side = v3.norm(side);
    const lift = (options.lift || 0.008) + (item.lift || 0);
    const w = typeof width === 'function' ? width(i / (path.length - 1)) : width;
    const h = typeof thickness === 'function' ? thickness(i / (path.length - 1)) : thickness;
    const t = i / (path.length - 1);
    const center = v3.add(s.localPos, v3.scale(s.localNormal, lift + h * 0.45));
    const ring = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const p = v3.add(center, v3.add(v3.scale(side, ca * w), v3.scale(s.localNormal, sa * h)));
      const n = v3.norm(v3.add(v3.scale(side, ca), v3.scale(s.localNormal, sa)));
      const highlight = options.highlightColor || [1.0, 0.88, 0.48];
      let shade = mixColor(color, highlight, (options.highlightStrength ?? 0.08) * (0.4 + (sa * 0.5 + 0.5) * 0.8));
      if (options.edgeColor) {
        const edge = Math.pow(Math.abs(t * 2.0 - 1.0), 8.0);
        shade = mixColor(shade, options.edgeColor, edge * (options.edgeStrength || 0.35));
      }
      builder.vertex(p, n, shade, material, options.melt || 0, options.delay || 0);
      ring.push(builder.vertices.length / VERTEX_FLOATS - 1);
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const j2 = (j + 1) % sides;
      builder.quad(rings[i][j], rings[i + 1][j], rings[i + 1][j2], rings[i][j2]);
    }
  }
}

function addTube(builder, points, radiusFn, color, material, sides = 10, reference = [0, 1, 0]) {
  const rings = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tangent = v3.norm(v3.sub(next, prev));
    let side = v3.cross(tangent, reference);
    if (v3.len(side) < 0.001) side = v3.cross(tangent, [1, 0, 0]);
    side = v3.norm(side);
    const up = v3.norm(v3.cross(side, tangent));
    const radius = radiusFn(i / (points.length - 1));
    const ring = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const n = v3.norm(v3.add(v3.scale(side, Math.cos(a)), v3.scale(up, Math.sin(a))));
      const p = v3.add(points[i], v3.scale(n, radius));
      builder.vertex(p, n, color, material, 0, 0);
      ring.push(builder.vertices.length / VERTEX_FLOATS - 1);
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const j2 = (j + 1) % sides;
      builder.quad(rings[i][j], rings[i + 1][j], rings[i + 1][j2], rings[i][j2]);
    }
  }
}

function addPyramid(builder, frame, radius, height, color, material, seed) {
  const rng = mulberry32(seed);
  const dropDelay = rng();
  const sides = 5 + Math.floor(rng() * 2);
  const base = [];
  const shoulder = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + rng() * 0.18;
    const rr = radius * (0.82 + rng() * 0.28);
    base.push(framePoint(frame, [Math.cos(a) * rr, Math.sin(a) * rr, 0.002]));
    shoulder.push(framePoint(frame, [Math.cos(a) * rr * 0.36, Math.sin(a) * rr * 0.36, height * 0.76]));
  }
  const tip = framePoint(frame, [radius * 0.08, -radius * 0.05, height]);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    addTriangle(builder, shoulder[i], shoulder[j], tip, mixColor(color, [1, 1, 1], 0.14), material, { delay: dropDelay });
    addQuad(builder, base[i], base[j], shoulder[j], shoulder[i], color, material, { delay: dropDelay });
    addTriangle(builder, frame.origin, base[j], base[i], color, material, { delay: dropDelay });
  }
}

function addFlake(builder, frame, radius, color, material, seed) {
  const rng = mulberry32(seed);
  const dropDelay = rng();
  const count = 5;
  const points = [];
  const normals = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const rr = radius * (0.65 + rng() * 0.55);
    const local = [Math.cos(a) * rr, Math.sin(a) * rr, rng() * radius * 0.42];
    points.push(framePoint(frame, local));
    normals.push(frameNormal(frame, v3.norm([Math.cos(a) * 0.25, Math.sin(a) * 0.25, 1])));
  }
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    addTriangle(builder, framePoint(frame, [0, 0, radius * 0.18]), points[i], points[j], color, material, {
      normals: [frame.n, normals[i], normals[j]],
      delay: dropDelay,
    });
  }
}

function buildButter(builder, model, frame, layer, seed) {
  const rng = mulberry32(seed);
  const center = sampleSurface(model, frame.n);
  const f = frameFromNormal(center.localNormal, frame.t);
  const lift = layer.level * 0.06;
  f.origin = v3.add(frame.origin, v3.scale(f.n, 0.012 + lift));
  builder.begin(false);
  const patFrame = rotateFrame(f, -0.13 + rng() * 0.08, 0.1);
  patFrame.origin = v3.add(f.origin, v3.scale(f.n, 0.06));
  addBeveledBox(builder, patFrame, [0.19, 0.16, 0.052], 0.022, (p) => {
    const shade = 0.5 + 0.5 * Math.sin(p[0] * 8 + p[2] * 5);
    return mixColor([1.0, 240.0 / 255.0, 160.0 / 255.0], [1.0, 247.0 / 255.0, 205.0 / 255.0], 0.24 + shade * 0.28);
  }, MATERIAL.butter, { melt: 0.62 });
  builder.end();

  builder.begin(true);
  addPuddleRing(builder, model, f, 0.08, 0.22 + layer.level * 0.018, [1.0, 216.0 / 255.0, 90.0 / 255.0], MATERIAL.butterPuddle, seed + 17);
  builder.end();
}

function buildCheese(builder, model, frame, layer, seed) {
  const rng = mulberry32(seed);
  builder.begin(false);
  // Two broad satin ribbons frame the butter and cream mounds rather than
  // cutting through them as the old radial star did.
  const lanes = [-0.25, 0.37];
  for (let k = 0; k < lanes.length; k++) {
    const phase = k * 1.9 + rng() * 0.35;
    const path = [];
    const segments = 42;
    for (let i = 0; i <= segments; i++) {
      const s = i / segments;
      const along = lerp(-0.46, 0.46, s);
      const lateral = lanes[k] + Math.sin(s * Math.PI * 2 + phase) * 0.03;
      const dir = surfaceDirectionNear(frame, along, lateral);
      path.push({ dir, lift: 0.008 + Math.sin(s * Math.PI) * 0.006 + layer.level * 0.03 });
    }
    const color = mixColor(
      [1.0, 190.0 / 255.0, 46.0 / 255.0],
      [1.0, 158.0 / 255.0, 24.0 / 255.0],
      k / (lanes.length - 1),
    );
    addSurfaceRibbon(
      builder,
      model,
      frame,
      path,
      (s) => 0.045 + Math.sin(s * Math.PI) * 0.025,
      (s) => 0.016 + Math.sin(s * Math.PI) * 0.01,
      color,
      MATERIAL.cheese,
      {
        melt: 0.38,
        lift: 0.008,
        sides: 10,
        highlightColor: [1.0, 0.86, 0.42],
        highlightStrength: 0.12,
        edgeColor: [1.0, 0.62, 0.12],
        edgeStrength: 0.18,
      },
    );
    for (const endpoint of [0, path.length - 1]) {
      const s = endpoint / (path.length - 1);
      const surface = sampleSurface(model, path[endpoint].dir);
      const capFrame = frameFromNormal(surface.localNormal, frame.t);
      const width = 0.045 + Math.sin(s * Math.PI) * 0.025;
      const thickness = 0.016 + Math.sin(s * Math.PI) * 0.01;
      capFrame.origin = v3.add(surface.localPos, v3.scale(surface.localNormal, path[endpoint].lift + thickness * 0.45));
      addSphere(builder, capFrame, [width, width, thickness * 0.85], color, MATERIAL.cheese, 12, 6, { melt: 0.38 });
    }
  }
  builder.end();
}

function baconColor(p) {
  const stripe = Math.sin(p[0] * 53 + p[1] * 37 + p[2] * 19);
  const noise = hash01(p[0] * 31, p[1] * 43, p[2] * 29);
  if (stripe > 0.58) return mixColor([0.91, 0.77, 0.56], [1.0, 0.93, 0.76], noise * 0.7);
  return mixColor([0.15, 0.012, 0.008], [0.5, 0.085, 0.035], noise * 0.82);
}

function buildBacon(builder, model, frame, layer, seed) {
  const rng = mulberry32(seed);
  const samples = scatterOnDome(model, frame, 14, 0.3, 0.15, rng);
  builder.begin(false);
  for (const s of samples) {
    const half = [0.09 + rng() * 0.04, 0.018 + rng() * 0.01, 0.032 + rng() * 0.016];
    const localFrame = rotateFrame(s.frame, rng() * Math.PI, (rng() - 0.5) * 0.32);
    localFrame.origin = v3.add(s.localPos, v3.scale(s.localNormal, half[1] + 0.006 + layer.level * 0.014));
    addBeveledBox(builder, localFrame, half, 0.008, baconColor, MATERIAL.bacon, { delay: rng(), faceDivisions: 4 });
  }
  builder.end();
}

function buildSourCream(builder, model, frame, layer, seed) {
  const rng = mulberry32(seed);
  const center = sampleSurface(model, frame.n);
  const f = frameFromNormal(center.localNormal, frame.t);
  const lift = layer.level * 0.08;
  f.origin = v3.add(frame.origin, v3.scale(f.n, 0.02 + lift));
  builder.begin(false);
  addSphere(builder, f, [0.23, 0.18, 0.064], [1.0, 253.0 / 255.0, 248.0 / 255.0], MATERIAL.cream, 28, 12, {
    colorFn: (unit) => mixColor([0.98, 0.975, 0.95], [1.0, 253.0 / 255.0, 248.0 / 255.0], 0.55 + unit[1] * 0.35),
  });
  const points = [];
  const segments = 92;
  for (let i = 0; i <= segments; i++) {
    const s = i / segments;
    const angle = s * Math.PI * 5.4 + 0.4;
    const radius = lerp(0.18, 0.015, s);
    const height = 0.05 + s * 0.3;
    points.push(framePoint(f, [Math.cos(angle) * radius, Math.sin(angle) * radius, height]));
  }
  addTube(builder, points, (s) => lerp(0.058, 0.015, s), [1.0, 253.0 / 255.0, 248.0 / 255.0], MATERIAL.cream, 12, f.n);
  addSphere(builder, { ...f, origin: points[points.length - 1] }, [0.016, 0.022, 0.016], [1.0, 253.0 / 255.0, 248.0 / 255.0], MATERIAL.cream, 12, 8);
  builder.end();

  builder.begin(false);
  for (let i = 0; i < 16; i++) {
    let ringFrame;
    if (i < 10) {
      const a = (i / 10) * Math.PI * 2 + rng() * 0.25;
      const radius = 0.12 + rng() * 0.13;
      const dir = surfaceDirectionNear(f, Math.cos(a) * radius, Math.sin(a) * radius);
      const s = sampleSurface(model, dir);
      ringFrame = frameFromNormal(s.localNormal, f.t);
      ringFrame.origin = v3.add(s.localPos, v3.scale(s.localNormal, 0.085 + layer.level * 0.09));
    } else {
      const s = (i - 10) / 5;
      const angle = s * Math.PI * 4 + 1.2;
      const radius = lerp(0.12, 0.05, s);
      ringFrame = frameFromNormal(f.n, f.t);
      ringFrame.origin = framePoint(f, [Math.cos(angle) * radius, Math.sin(angle) * radius, 0.16 + s * 0.1 + layer.level * 0.09]);
    }
    ringFrame = rotateFrame(ringFrame, rng() * Math.PI, (rng() - 0.5) * 0.2);
    const green = mixColor([0.025, 0.52, 0.025], [0.22, 0.9, 0.075], rng());
    addTorus(builder, ringFrame, 0.021 + rng() * 0.006, 0.0055, green, MATERIAL.chive, 12, 5);
  }
  builder.end();
}

function buildSaltPepper(builder, model, frame, layer, seed) {
  const rng = mulberry32(seed);
  const samples = scatterOnDome(model, frame, 40, 0.3, 0.15, rng);
  builder.begin(false);
  for (let i = 0; i < 18; i++) {
    const s = samples[i];
    const radius = 0.018 + rng() * 0.01;
    const localFrame = rotateFrame(s.frame, rng() * Math.PI, (rng() - 0.5) * 0.3);
    localFrame.origin = v3.add(s.localPos, v3.scale(s.localNormal, radius * 0.72 + layer.level * 0.012));
    addSphere(builder, localFrame, [radius, radius * 0.86, radius], mixColor([0.035, 0.025, 0.018], [0.14, 0.09, 0.045], rng()), MATERIAL.pepper, 8, 5, {
      wobble: 0.16,
      phase: rng() * 10,
      delay: rng(),
    });
  }
  builder.end();

  builder.begin(true);
  for (let i = 18; i < 40; i++) {
    const s = samples[i];
    const radius = 0.015 + rng() * 0.018;
    const localFrame = rotateFrame(s.frame, rng() * Math.PI, (rng() - 0.5) * 0.35);
    localFrame.origin = v3.add(s.localPos, v3.scale(s.localNormal, 0.004 + layer.level * 0.014));
    const color = mixColor([0.84, 0.88, 0.9], [1.0, 0.99, 0.94], rng());
    if (i % 4 === 0) {
      addFlake(builder, localFrame, radius * 1.08, color, MATERIAL.salt, seed + i * 7);
    } else {
      addPyramid(builder, localFrame, radius, radius * (1.15 + rng() * 0.8), color, MATERIAL.salt, seed + i * 7);
    }
  }
  builder.end();
}

function buildChili(builder, model, frame, layer, seed) {
  const rng = mulberry32(seed);
  const samples = scatterOnDome(model, frame, 32, 0.3, 0.15, rng);
  builder.begin(false);
  for (let i = 0; i < 32; i++) {
    const s = samples[i];
    const localFrame = rotateFrame(s.frame, rng() * Math.PI, (rng() - 0.5) * 0.3);
    if (i < 22) {
      const radius = 0.02 + rng() * 0.02;
      localFrame.origin = v3.add(s.localPos, v3.scale(s.localNormal, 0.007 + layer.level * 0.012));
      const color = mixColor([0.48, 0.045, 0.015], [0.9, 0.19, 0.035], rng());
      addFlake(builder, localFrame, radius, color, MATERIAL.chili, seed + i * 11);
    } else {
      const radius = 0.012 + rng() * 0.007;
      localFrame.origin = v3.add(s.localPos, v3.scale(s.localNormal, radius * 0.65 + layer.level * 0.012));
      const color = mixColor([0.55, 0.3, 0.06], [0.95, 0.72, 0.22], rng());
      addSphere(builder, localFrame, [radius * 0.72, radius * 0.58, radius * 1.45], color, MATERIAL.seed, 8, 5, { delay: rng() });
    }
  }
  builder.end();
}

function buildKetchup(builder, model, frame, layer, seed) {
  const rng = mulberry32(seed);
  builder.begin(false);
  const path = [];
  const segments = 84;
  for (let i = 0; i <= segments; i++) {
    const s = i / segments;
    const along = lerp(-0.44, 0.44, s);
    const lateral = -0.36 + Math.sin(s * Math.PI * 4.25 + 0.25) * 0.03;
    const dir = surfaceDirectionNear(frame, along, lateral);
    path.push({ dir, lift: Math.sin(s * Math.PI) * 0.008 + layer.level * 0.026 });
  }
  addSurfaceRibbon(
    builder,
    model,
    frame,
    path,
    (s) => 0.03 + 0.014 * Math.sin(s * Math.PI),
    0.018,
    mixColor([0.78, 0.025, 0.02], [0.94, 0.08, 0.035], 0.35 + rng() * 0.2),
    MATERIAL.ketchup,
    { melt: 0.08, lift: 0.007, sides: 10, highlightColor: [1.0, 0.34, 0.18], highlightStrength: 0.11, edgeColor: [0.34, 0.002, 0.004], edgeStrength: 0.38 },
  );
  const end = sampleSurface(model, path[path.length - 1].dir);
  const endFrame = frameFromNormal(end.localNormal, frame.t);
  endFrame.origin = v3.add(end.localPos, v3.scale(end.localNormal, 0.03 + layer.level * 0.026));
  addSphere(builder, endFrame, [0.036, 0.036, 0.022], [0.84, 0.035, 0.025], MATERIAL.ketchup, 12, 7);
  builder.end();
}

function buildCaviar(builder, model, frame, layer, seed) {
  const rng = mulberry32(seed);
  builder.begin(false);
  const rings = [
    { count: 1, radius: 0, height: 0.06 },
    { count: 5, radius: 0.032, height: 0.05 },
    { count: 7, radius: 0.062, height: 0.035 },
    { count: 6, radius: 0.09, height: 0.02 },
  ];
  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + r * 0.47 + (rng() - 0.5) * 0.12;
      const radius = ring.radius * (0.94 + rng() * 0.12);
      const dir = surfaceDirectionNear(frame, Math.cos(a) * radius, Math.sin(a) * radius);
      const s = sampleSurface(model, dir);
      const f = frameFromNormal(s.localNormal, frame.t);
      const pearlRadius = 0.022 + rng() * 0.006 - r * 0.001;
      f.origin = v3.add(s.localPos, v3.scale(s.localNormal, ring.height + pearlRadius * 0.72 + layer.level * 0.06));
      const color = mixColor([0.008, 0.009, 0.013], [0.055, 0.052, 0.043], rng() * 0.7);
      addSphere(builder, f, [pearlRadius, pearlRadius * 0.9, pearlRadius], color, MATERIAL.caviar, 18, 12, {
        colorFn: (unit) => mixColor(color, [0.11, 0.1, 0.085], Math.max(0, unit[1]) * 0.22),
        delay: rng(),
      });
    }
  }

  // Three tiny, irregular 24K gold-leaf flecks catch the afternoon sun.
  const flecks = [
    [-0.06, 0.035, -0.02],
    [0.075, -0.045, 0.018],
    [0.01, 0.095, 0.008],
  ];
  for (let i = 0; i < flecks.length; i++) {
    const [x, z, shift] = flecks[i];
    const dir = surfaceDirectionNear(frame, x, z);
    const s = sampleSurface(model, dir);
    const f = frameFromNormal(s.localNormal, frame.t);
    f.origin = v3.add(s.localPos, v3.scale(s.localNormal, 0.14 + layer.level * 0.06));
    f.origin = v3.add(f.origin, v3.scale(f.t, shift));
    const a = framePoint(f, [-0.02, -0.011, 0]);
    const b = framePoint(f, [0.021, -0.007, 0.003]);
    const c = framePoint(f, [0.014, 0.016, 0.006]);
    const d = framePoint(f, [-0.015, 0.01, 0.001]);
    addTriangle(builder, a, b, c, [1.0, 0.72, 0.16], MATERIAL.gold, { normals: [f.n, f.n, f.n] });
    addTriangle(builder, a, c, d, [0.95, 0.55, 0.08], MATERIAL.gold, { normals: [f.n, f.n, f.n] });
  }
  builder.end();
}

const TOPPING_BUILDERS = [
  buildButter,
  buildCheese,
  buildBacon,
  buildSourCream,
  buildSaltPepper,
  buildChili,
  buildKetchup,
  buildCaviar,
];

function getLayers(sys) {
  if (!sys || typeof sys !== 'object') return null;
  if (!Array.isArray(sys.toppings)) sys.toppings = [];
  return sys.toppings;
}

function markToppingsDirty(sys, delta = 1) {
  sys.toppingsVersion = (Number(sys.toppingsVersion) || 0) + delta;
  sys.toppingsDirty = true;
  const counts = Array(8).fill(0);
  for (const layer of sys.toppings || []) {
    if (layer && Number.isInteger(layer.toppingIdx) && layer.toppingIdx >= 0 && layer.toppingIdx < 8) counts[layer.toppingIdx]++;
  }
  sys.toppingCounts = counts;
  sys.activeToppingIds = counts.map((count, index) => count > 0 ? TOPPINGS[index].id : null).filter(Boolean);
  sys.activeToppingIndices = counts.map((count, index) => count > 0 ? index : -1).filter((index) => index >= 0);
}

export function createToppingsRenderer(gl) {
  if (!gl) throw new Error('createToppingsRenderer requires a WebGL2 context');
  const cached = rendererCache.get(gl);
  if (cached) return cached;

  const program = compileProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER, 'toppings');
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ebo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);

  const attributes = [
    { location: 0, size: 3, offset: 0 },
    { location: 1, size: 3, offset: 3 * 4 },
    { location: 2, size: 3, offset: 6 * 4 },
    { location: 3, size: 4, offset: 9 * 4 },
    { location: 4, size: 3, offset: 13 * 4 },
  ];
  for (const attribute of attributes) {
    gl.enableVertexAttribArray(attribute.location);
    gl.vertexAttribPointer(attribute.location, attribute.size, gl.FLOAT, false, VERTEX_STRIDE, attribute.offset);
  }
  gl.bindVertexArray(null);

  const uniformNames = [
    'u_viewProj', 'u_rot', 'u_anchor', 'u_normalAxis',
    'u_animT', 'u_dropHeight', 'u_melt', 'u_eye',
    'u_sunDir', 'u_time',
  ];
  const uniforms = {};
  for (const name of uniformNames) uniforms[name] = gl.getUniformLocation(program, name);

  const renderer = {
    gl,
    program,
    vao,
    vbo,
    ebo,
    uniforms,
    version: -1,
    vertexCount: 0,
    indexCount: 0,
    gpuRanges: [],
    rebuild(layers) {
      let vertexCount = 0;
      let indexCount = 0;
      for (const layer of layers) {
        vertexCount += layer.mesh.vertices.length / VERTEX_FLOATS;
        indexCount += layer.mesh.indices.length;
      }
      const vertices = new Float32Array(vertexCount * VERTEX_FLOATS);
      const indices = new Uint32Array(indexCount);
      const gpuRanges = [];
      let vertexOffset = 0;
      let indexOffset = 0;
      for (const layer of layers) {
        const mesh = layer.mesh;
        vertices.set(mesh.vertices, vertexOffset * VERTEX_FLOATS);
        const layerIndexStart = indexOffset;
        for (let i = 0; i < mesh.indices.length; i++) indices[indexOffset + i] = mesh.indices[i] + vertexOffset;
        gpuRanges.push(mesh.ranges.map((range) => ({
          start: layerIndexStart + range.start,
          count: range.count,
          transparent: range.transparent,
        })));
        vertexOffset += mesh.vertices.length / VERTEX_FLOATS;
        indexOffset += mesh.indices.length;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.DYNAMIC_DRAW);
      renderer.vertexCount = vertexCount;
      renderer.indexCount = indexCount;
      renderer.gpuRanges = gpuRanges;
      renderer.version = -1;
    },
    dispose() {
      try {
        gl.deleteBuffer(vbo);
        gl.deleteBuffer(ebo);
        gl.deleteVertexArray(vao);
        gl.deleteProgram(program);
      } catch {
        // Context loss is harmless during teardown.
      }
      rendererCache.delete(gl);
    },
  };
  rendererCache.set(gl, renderer);
  return renderer;
}

export function resetToppings(sys) {
  const layers = getLayers(sys);
  if (!layers) return;
  layers.length = 0;
  sys.toppingSerial = 0;
  sys.toppingSeed = (Number(sys.toppingSeed) || 1) + 1;
  markToppingsDirty(sys);
}

export function addTopping(sys, toppingIdx, potatoModel, rotMat) {
  const layers = getLayers(sys);
  const index = Number(toppingIdx);
  if (!layers || !Number.isInteger(index) || index < 0 || index >= TOPPINGS.length) return false;

  const existing = layers.filter((layer) => layer.toppingIdx === index);
  let level = existing.length;
  if (level >= MAX_LAYERS_PER_TOPPING) {
    // A third click neatly refreshes the oldest layer instead of growing forever.
    const oldest = existing[0];
    const removeAt = layers.indexOf(oldest);
    if (removeAt >= 0) layers.splice(removeAt, 1);
    level = MAX_LAYERS_PER_TOPPING - 1;
  }

  const top = rotMat ? v3.norm([rotMat[1], rotMat[5], rotMat[9]]) : [0, 1, 0];
  const topCenter = sampleSurface(potatoModel, top);
  const topFrame = frameFromNormal(topCenter.localNormal, [1, 0, 0]);
  topFrame.origin = topCenter.localPos;
  const placement = TOPPING_PLACEMENT[index] || [0, 0];
  const direction = surfaceDirectionNear(topFrame, placement[0], placement[1]);
  const center = sampleSurface(potatoModel, direction);
  const frame = frameFromNormal(center.localNormal, topFrame.t);
  frame.origin = center.localPos;

  sys.toppingSerial = (Number(sys.toppingSerial) || 0) + 1;
  const seed = ((Number(sys.toppingSeed) || 1) * 7919 + index * 104729 + sys.toppingSerial * 1543 + level * 3571) >>> 0;
  const mesh = new MeshBuilder();
  TOPPING_BUILDERS[index](mesh, potatoModel, frame, { level }, seed);
  if (mesh.indices.length === 0) return false;

  const recipe = TOPPING_RECIPES[index];
  const layer = {
    toppingIdx: index,
    id: TOPPINGS[index].id,
    key: TOPPINGS[index].key,
    level,
    seed,
    mesh,
    anchor: center.localPos,
    normalAxis: frame.n,
    tangentAxis: frame.t,
    bitangentAxis: frame.b,
    animT: 0,
    meltT: recipe.melt > 0 ? 0 : 1,
    meltDuration: recipe.melt,
    dropHeight: recipe.drop,
  };
  layers.push(layer);
  markToppingsDirty(sys);
  return true;
}

export function stepToppings(sys, dt) {
  const layers = getLayers(sys);
  if (!layers) return;
  const delta = Math.max(0, Number(dt) || 0);
  for (const layer of layers) {
    layer.animT = clamp((Number(layer.animT) || 0) + delta / DROP_DURATION, 0, 1);
    if (layer.meltDuration > 0) {
      layer.meltT = clamp((Number(layer.meltT) || 0) + delta / layer.meltDuration, 0, 1);
    } else {
      layer.meltT = 1;
    }
  }
}

export function drawToppings(gl, sys, cam, rotMat, sunDir, time) {
  const layers = sys && Array.isArray(sys.toppings) ? sys.toppings : null;
  if (!gl || !layers || layers.length === 0) return;
  const renderer = rendererCache.get(gl) || createToppingsRenderer(gl);
  if (sys.toppingsDirty || renderer.version !== sys.toppingsVersion) {
    renderer.rebuild(layers);
    renderer.version = sys.toppingsVersion;
    sys.toppingsDirty = false;
  }
  if (!renderer.indexCount) return;

  const previous = {
    depthTest: gl.isEnabled(gl.DEPTH_TEST),
    cull: gl.isEnabled(gl.CULL_FACE),
    blend: gl.isEnabled(gl.BLEND),
    depthMask: gl.getParameter(gl.DEPTH_WRITEMASK),
    depthFunc: gl.getParameter(gl.DEPTH_FUNC),
    blendSrcRgb: gl.getParameter(gl.BLEND_SRC_RGB),
    blendDstRgb: gl.getParameter(gl.BLEND_DST_RGB),
    blendSrcAlpha: gl.getParameter(gl.BLEND_SRC_ALPHA),
    blendDstAlpha: gl.getParameter(gl.BLEND_DST_ALPHA),
  };

  try {
    gl.useProgram(renderer.program);
    gl.bindVertexArray(renderer.vao);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.uniformMatrix4fv(renderer.uniforms.u_viewProj, false, cam.viewProj);
    gl.uniformMatrix4fv(renderer.uniforms.u_rot, false, rotMat || m4.identity());
    gl.uniform3fv(renderer.uniforms.u_eye, cam.eye || [0, 3, 4]);
    gl.uniform3fv(renderer.uniforms.u_sunDir, v3.norm(sunDir || SUN_DIR));
    gl.uniform1f(renderer.uniforms.u_time, Number(time) || 0);

    // Opaque morsels first, then wet puddles and translucent salt crystals.
    for (let pass = 0; pass < 2; pass++) {
      const transparentPass = pass === 1;
      if (transparentPass) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
      } else {
        gl.disable(gl.BLEND);
        gl.depthMask(true);
      }
      for (let i = 0; i < layers.length; i++) {
        const layer = layers[i];
        const ranges = renderer.gpuRanges[i] || [];
        for (const range of ranges) {
          if (range.transparent !== transparentPass || range.count <= 0) continue;
          gl.uniform3fv(renderer.uniforms.u_anchor, layer.anchor);
          gl.uniform3fv(renderer.uniforms.u_normalAxis, layer.normalAxis);
          gl.uniform1f(renderer.uniforms.u_animT, clamp(Number(layer.animT) || 0, 0, 1));
          gl.uniform1f(renderer.uniforms.u_dropHeight, Number(layer.dropHeight) || 0);
          gl.uniform1f(renderer.uniforms.u_melt, smoothstep(0, 1, Number(layer.meltT) || 0));
          gl.drawElements(gl.TRIANGLES, range.count, gl.UNSIGNED_INT, range.start * 4);
        }
      }
    }
  } finally {
    gl.bindVertexArray(null);
    gl.depthMask(previous.depthMask);
    gl.depthFunc(previous.depthFunc);
    if (previous.blend) {
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(previous.blendSrcRgb, previous.blendDstRgb, previous.blendSrcAlpha, previous.blendDstAlpha);
    } else {
      gl.disable(gl.BLEND);
    }
    if (previous.cull) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
    if (previous.depthTest) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
  }
}

export function getActiveToppingIds(sys) {
  const layers = sys && Array.isArray(sys.toppings) ? sys.toppings : [];
  const active = [];
  const seen = new Set();
  for (let i = 0; i < TOPPINGS.length; i++) {
    if (layers.some((layer) => layer && layer.toppingIdx === i) && !seen.has(TOPPINGS[i].id)) {
      seen.add(TOPPINGS[i].id);
      active.push(TOPPINGS[i].id);
    }
  }
  return active;
}

// --- Cozy 99 x 99 canvas icon artwork ---------------------------------------

function roundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function softEllipseShadow(ctx, x, y, rx, ry, alpha = 0.18) {
  ctx.save();
  for (let i = 3; i >= 1; i--) {
    ctx.fillStyle = `rgba(74, 42, 18, ${alpha * (4 - i) * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx + i * 1.8, ry + i * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWarmCreamPill(ctx) {
  ctx.save();
  const pill = ctx.createLinearGradient(8, 3, 91, 96);
  pill.addColorStop(0, '#fffdf6');
  pill.addColorStop(0.48, '#fff7e8');
  pill.addColorStop(1, '#f1dfc1');
  ctx.shadowColor = 'rgba(91, 53, 20, 0.17)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  roundedRectPath(ctx, 3, 3, 93, 93, 27);
  ctx.fillStyle = pill;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(145, 96, 48, 0.20)';
  ctx.stroke();

  const innerLight = ctx.createRadialGradient(34, 22, 2, 50, 48, 58);
  innerLight.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  innerLight.addColorStop(0.62, 'rgba(255, 250, 238, 0.16)');
  innerLight.addColorStop(1, 'rgba(255, 250, 238, 0)');
  roundedRectPath(ctx, 4, 4, 91, 91, 26);
  ctx.fillStyle = innerLight;
  ctx.fill();
  ctx.restore();
}

function drawPotatoBase(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(74, 42, 18, 0.16)';
  ctx.beginPath();
  ctx.ellipse(50, 82, 31, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  const gradient = ctx.createLinearGradient(25, 35, 70, 82);
  gradient.addColorStop(0, '#ffe6a0');
  gradient.addColorStop(0.42, '#f4c55e');
  gradient.addColorStop(1, '#bd7728');
  ctx.fillStyle = gradient;
  ctx.strokeStyle = '#9b5925';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 58);
  ctx.bezierCurveTo(14, 42, 30, 33, 49, 34);
  ctx.bezierCurveTo(69, 33, 85, 44, 85, 59);
  ctx.bezierCurveTo(84, 74, 68, 83, 49, 82);
  ctx.bezierCurveTo(30, 83, 15, 73, 14, 58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.globalAlpha = 0.32;
  ctx.fillStyle = '#9b5c25';
  const rng = mulberry32(1204);
  for (let i = 0; i < 34; i++) {
    const x = 20 + rng() * 59;
    const y = 43 + rng() * 33;
    if (((x - 50) / 34) ** 2 + ((y - 59) / 23) ** 2 < 0.82) {
      ctx.beginPath();
      ctx.ellipse(x, y, 0.6 + rng() * 1.1, 0.45 + rng() * 0.7, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255, 246, 196, 0.68)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 49);
  ctx.bezierCurveTo(33, 40, 46, 39, 57, 41);
  ctx.stroke();
  ctx.restore();
}

function iconButter(ctx) {
  ctx.save();
  softEllipseShadow(ctx, 51, 68, 27, 9, 0.2);
  const puddle = ctx.createRadialGradient(45, 55, 2, 51, 61, 30);
  puddle.addColorStop(0, 'rgba(255, 226, 119, 0.92)');
  puddle.addColorStop(0.58, 'rgba(239, 174, 43, 0.82)');
  puddle.addColorStop(1, 'rgba(190, 112, 16, 0.28)');
  ctx.fillStyle = puddle;
  ctx.beginPath();
  ctx.ellipse(51, 61, 29, 14, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 236, 156, 0.78)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(51, 60, 25, 10.5, -0.08, Math.PI * 1.05, Math.PI * 1.85);
  ctx.stroke();

  ctx.translate(49, 50);
  ctx.rotate(-0.15);
  ctx.fillStyle = '#cf9635';
  roundedRectPath(ctx, -20, -10, 40, 27, 6);
  ctx.fill();
  const g = ctx.createLinearGradient(-18, -17, 16, 14);
  g.addColorStop(0, '#fff8d2');
  g.addColorStop(0.42, '#ffe9a0');
  g.addColorStop(1, '#efc75e');
  ctx.fillStyle = g;
  roundedRectPath(ctx, -20, -17, 40, 27, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 252, 222, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-13, -11);
  ctx.quadraticCurveTo(-2, -14, 11, -11);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 238, 0.72)';
  ctx.beginPath();
  ctx.ellipse(-7, -8, 6.5, 1.5, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function iconCheese(ctx) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const cheeseGradient = ctx.createLinearGradient(20, 36, 79, 74);
  cheeseGradient.addColorStop(0, '#ffd45c');
  cheeseGradient.addColorStop(0.46, '#f5a51b');
  cheeseGradient.addColorStop(1, '#c95b08');
  for (let i = 0; i < 5; i++) {
    const y = 41 + i * 7;
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(20, y + 8);
      ctx.bezierCurveTo(33, y - 8, 43, y + 13, 55, y + 1);
      ctx.bezierCurveTo(66, y - 8, 73, y + 2, 80, y - 4);
    };
    trace();
    ctx.strokeStyle = 'rgba(111, 44, 4, 0.34)';
    ctx.lineWidth = 9;
    ctx.stroke();
    trace();
    ctx.strokeStyle = cheeseGradient;
    ctx.lineWidth = 7.2;
    ctx.stroke();
    ctx.save();
    ctx.translate(0, -1.35);
    trace();
    ctx.strokeStyle = 'rgba(255, 241, 167, 0.78)';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(116, 39, 4, 0.55)';
    ctx.beginPath();
    ctx.ellipse(22 + i * 1.4, y + 6.5, 1.5, 0.8, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function iconBacon(ctx) {
  const rng = mulberry32(221);
  ctx.save();
  softEllipseShadow(ctx, 50, 70, 29, 8, 0.16);
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng());
    const x = 50 + Math.cos(a) * r * 28;
    const y = 56 + Math.sin(a) * r * 17;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng() * Math.PI);
    ctx.fillStyle = 'rgba(62, 16, 8, 0.28)';
    roundedRectPath(ctx, -7, -2.8, 14, 7.6, 2);
    ctx.fill();
    const g = ctx.createLinearGradient(-6, -4, 6, 4);
    g.addColorStop(0, i % 3 ? '#b94a2c' : '#a23822');
    g.addColorStop(0.55, '#7c2317');
    g.addColorStop(1, '#4b120d');
    ctx.fillStyle = g;
    roundedRectPath(ctx, -7, -4, 14, 7.6, 2);
    ctx.fill();
    ctx.strokeStyle = i % 2 ? '#f1c59a' : '#ddb086';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-4.8, -1.4);
    ctx.bezierCurveTo(-2.2, 1.2, 0.8, -2.1, 4.7, 0.4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 190, 126, 0.5)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(-4.5, -2.6);
    ctx.lineTo(3.8, -2.6);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function iconSourCream(ctx) {
  ctx.save();
  softEllipseShadow(ctx, 50, 72, 24, 7, 0.18);
  const g = ctx.createLinearGradient(35, 30, 64, 72);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#f5f2e9');
  g.addColorStop(1, '#d8d3c5');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(28, 63);
  ctx.bezierCurveTo(24, 51, 39, 49, 40, 40);
  ctx.bezierCurveTo(42, 30, 57, 30, 59, 40);
  ctx.bezierCurveTo(62, 49, 76, 51, 72, 63);
  ctx.bezierCurveTo(66, 73, 35, 74, 28, 63);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f6f2e7';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(50, 61 - i * 9, 18 - i * 4, 5, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
  const rng = mulberry32(301);
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 18;
    const x = 50 + Math.cos(a) * r;
    const y = 53 + Math.sin(a) * r * 0.55;
    const rotation = rng() * Math.PI;
    ctx.strokeStyle = '#237c20';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(x, y, 2.5, 1.3, rotation, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#67d34b';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.ellipse(x - 0.25, y - 0.35, 2.15, 1.05, rotation, Math.PI * 1.05, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();
}

function iconSaltPepper(ctx) {
  const rng = mulberry32(404);
  ctx.save();
  softEllipseShadow(ctx, 50, 71, 30, 7, 0.13);
  for (let i = 0; i < 30; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng());
    const x = 50 + Math.cos(a) * r * 29;
    const y = 56 + Math.sin(a) * r * 18;
    const size = 1.8 + rng() * 2.2;
    ctx.fillStyle = 'rgba(125, 132, 128, 0.28)';
    ctx.beginPath();
    ctx.moveTo(x + 0.7, y - size + 0.8);
    ctx.lineTo(x + size * 0.8 + 0.7, y + size * 0.65 + 0.8);
    ctx.lineTo(x - size * 0.75 + 0.7, y + size * 0.55 + 0.8);
    ctx.closePath();
    ctx.fill();
    const g = ctx.createLinearGradient(x - size, y - size, x + size, y + size);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, i % 4 ? '#f4f5ee' : '#dfe8e9');
    g.addColorStop(1, '#aeb9b7');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + size * 0.8, y + size * 0.65);
    ctx.lineTo(x - size * 0.75, y + size * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x - size * 0.1, y + size * 0.18);
    ctx.lineTo(x + size * 0.8, y + size * 0.65);
    ctx.stroke();
  }
  for (let i = 0; i < 25; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng());
    const x = 50 + Math.cos(a) * r * 30;
    const y = 57 + Math.sin(a) * r * 18;
    const radius = 1.2 + rng() * 1.2;
    ctx.fillStyle = i % 3 ? '#2b211b' : '#503826';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(196, 151, 103, 0.38)';
    ctx.beginPath();
    ctx.arc(x - radius * 0.28, y - radius * 0.32, radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function iconChili(ctx) {
  const rng = mulberry32(505);
  ctx.save();
  softEllipseShadow(ctx, 50, 72, 30, 7, 0.12);
  for (let i = 0; i < 32; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng());
    const x = 50 + Math.cos(a) * r * 30;
    const y = 56 + Math.sin(a) * r * 19;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng() * Math.PI);
    ctx.fillStyle = 'rgba(80, 19, 5, 0.3)';
    ctx.beginPath();
    ctx.moveTo(-3.4, -1.2);
    ctx.lineTo(2.8, -1.9);
    ctx.lineTo(3.5, 2.2);
    ctx.lineTo(-2.2, 3);
    ctx.closePath();
    ctx.fill();
    const g = ctx.createLinearGradient(-3, -2, 3, 2);
    g.addColorStop(0, i % 3 ? '#e35a27' : '#c93318');
    g.addColorStop(1, '#8e1e0d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-3.4, -1.8);
    ctx.lineTo(2.8, -2.5);
    ctx.lineTo(3.5, 1.6);
    ctx.lineTo(-2.2, 2.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 160, 83, 0.48)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(-2.2, -1.35);
    ctx.lineTo(2.1, -1.85);
    ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < 15; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng());
    const x = 50 + Math.cos(a) * r * 29;
    const y = 57 + Math.sin(a) * r * 17;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng() * Math.PI);
    const g = ctx.createLinearGradient(-2.7, -1.2, 2.7, 1.2);
    g.addColorStop(0, '#f6d27c');
    g.addColorStop(1, '#b97822');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 2.7, 1.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function iconKetchup(ctx) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const trace = () => {
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const s = i / 72;
      const x = 19 + s * 61;
      const y = 56 + Math.sin(s * Math.PI * 4.25 + 0.25) * 13;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  };
  trace();
  ctx.strokeStyle = 'rgba(88, 8, 5, 0.3)';
  ctx.lineWidth = 11;
  ctx.stroke();
  const ketchupGradient = ctx.createLinearGradient(20, 40, 78, 72);
  ketchupGradient.addColorStop(0, '#f04428');
  ketchupGradient.addColorStop(0.5, '#d92316');
  ketchupGradient.addColorStop(1, '#9e120e');
  trace();
  ctx.strokeStyle = ketchupGradient;
  ctx.lineWidth = 8.2;
  ctx.stroke();
  ctx.save();
  ctx.translate(0, -1.7);
  trace();
  ctx.strokeStyle = 'rgba(255, 174, 126, 0.82)';
  ctx.lineWidth = 1.45;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#b91610';
  ctx.beginPath();
  ctx.arc(79, 52, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 235, 0.78)';
  ctx.beginPath();
  ctx.ellipse(77.7, 50.6, 1.25, 0.7, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function iconCaviar(ctx) {
  const rng = mulberry32(707);
  const pearls = [];
  const rings = [{ count: 1, radius: 0, y: 42 }, { count: 6, radius: 9, y: 46 }, { count: 9, radius: 17, y: 51 }, { count: 8, radius: 24, y: 57 }];
  for (let r = 0; r < rings.length; r++) {
    for (let i = 0; i < rings[r].count; i++) {
      const a = (i / rings[r].count) * Math.PI * 2 + r * 0.5;
      pearls.push({ x: 50 + Math.cos(a) * rings[r].radius, y: rings[r].y + Math.sin(a) * rings[r].radius * 0.48, radius: 5.1 + rng() * 1.2 });
    }
  }
  pearls.sort((a, b) => a.y - b.y);
  ctx.save();
  softEllipseShadow(ctx, 50, 68, 27, 8, 0.22);
  for (const pearl of pearls) {
    const g = ctx.createRadialGradient(pearl.x - 1.8, pearl.y - 2, 0.35, pearl.x, pearl.y, pearl.radius);
    g.addColorStop(0, '#8b867b');
    g.addColorStop(0.18, '#3a3936');
    g.addColorStop(0.58, '#111214');
    g.addColorStop(1, '#010203');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pearl.x, pearl.y, pearl.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 108, 86, 0.28)';
    ctx.lineWidth = 0.55;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,245,0.88)';
    ctx.beginPath();
    ctx.ellipse(pearl.x - pearl.radius * 0.3, pearl.y - pearl.radius * 0.36, pearl.radius * 0.2, pearl.radius * 0.12, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const gold = ctx.createLinearGradient(38, 40, 64, 58);
  gold.addColorStop(0, '#fff0a3');
  gold.addColorStop(0.45, '#e8b84e');
  gold.addColorStop(1, '#a86b16');
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.moveTo(38, 45); ctx.lineTo(45, 41); ctx.lineTo(48, 46); ctx.lineTo(42, 49); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(57, 53); ctx.lineTo(63, 50); ctx.lineTo(64, 55); ctx.lineTo(58, 57); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(47, 60); ctx.lineTo(51, 58); ctx.lineTo(52, 61); ctx.lineTo(48, 62); ctx.closePath(); ctx.fill();
  ctx.restore();
}

const ICON_PAINTERS = [iconButter, iconCheese, iconBacon, iconSourCream, iconSaltPepper, iconChili, iconKetchup, iconCaviar];

export function renderToppingThumbnail(toppingIdx, canvas) {
  const index = Number(toppingIdx);
  if (!Number.isInteger(index) || index < 0 || index >= ICON_PAINTERS.length || !canvas) return false;
  try {
    canvas.width = 99;
    canvas.height = 99;

    // Render at 2x and downsample once for clean rounded edges and crisp
    // crystalline highlights while preserving the public 99 x 99 contract.
    const supersample = 2;
    const artwork = typeof document !== 'undefined' ? document.createElement('canvas') : canvas;
    if (artwork !== canvas) {
      artwork.width = 99 * supersample;
      artwork.height = 99 * supersample;
    }
    const ctx = artwork.getContext('2d');
    if (!ctx) return false;
    const renderScale = artwork === canvas ? 1 : supersample;
    ctx.setTransform?.(renderScale, 0, 0, renderScale, 0, 0);
    ctx.clearRect(0, 0, 99, 99);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    drawWarmCreamPill(ctx);
    ctx.save();
    ctx.translate(0, -2);
    drawPotatoBase(ctx);
    ICON_PAINTERS[index](ctx);
    ctx.restore();

    if (artwork !== canvas) {
      const output = canvas.getContext('2d');
      if (!output) return false;
      output.setTransform?.(1, 0, 0, 1, 0, 0);
      output.clearRect(0, 0, 99, 99);
      output.globalAlpha = 1;
      output.globalCompositeOperation = 'source-over';
      output.imageSmoothingEnabled = true;
      output.imageSmoothingQuality = 'high';
      output.drawImage(artwork, 0, 0, 99, 99);
    }
    return true;
  } catch {
    return false;
  }
}
