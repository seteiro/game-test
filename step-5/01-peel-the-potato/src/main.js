// Peel the Potato — interactive controller.
// Rendering, physics, audio, i18n, and sharing stay in their frozen modules;
// this file owns only the browser/game-loop glue.

import {
  clamp,
  createCamera,
  m4,
  quat,
  v3,
} from './math3d.js';
import {
  PEEL_COMPLETE_THRESHOLD,
  POTATO_CENTER,
  SUN_DIR,
  TOPPINGS,
  VARIETIES,
} from './contract.js';
import {
  createPotatoModel,
  drawPotato,
  generatePotato,
  getPeeledPercent,
  raycastPotato,
  renderVarietyThumbnail,
} from './potato_model.js';
import {
  beginPeel,
  createPeelSystem,
  drawPeels,
  endPeel,
  getTableShadowPoints,
  resetPeels,
  stepPeels,
  triggerQuickPeel,
  updatePeel,
} from './peel_physics.js';
import {
  addTopping,
  createToppingsRenderer,
  drawToppings,
  getActiveToppingIds,
  renderToppingThumbnail,
  resetToppings,
  stepToppings,
} from './toppings_3d.js';
import { createAsmrAudio } from './audio_asmr.js';
import { createStageRenderer } from './stage_paper.js';
import {
  applyI18n,
  getLang,
  setLang,
  t,
} from './i18n.js';
import {
  clearShelf,
  generateBragCard,
  loadShelf,
  openBragDialog,
  renderShelfDialog,
  saveToShelf,
} from './share_shelf.js';
import {
  createFxParticles,
  drawFx,
  emitCompleteCelebration,
  emitPeelCrumbs,
  emitToppingBurst,
  resetFx,
  stepFx,
} from './fx_particles.js';
import {
  computePeelGrade,
  rollSpecimen,
  showCozyToast,
} from './rare_potatoes.js';
import {
  bindKeyboardShortcuts,
  bindPinchZoom,
  createHaptics,
  createStripMeter,
} from './gestures_polish.js';

const SHELF_STORAGE_KEY = 'peel_potato_shelf_v1';
const DEFAULT_ZOOM = 0.88;
const MIN_ZOOM = 0.68;
const MAX_ZOOM = 1.65;
const INITIAL_TILT_RAD = -8 * Math.PI / 180;
const ROTATE_GAIN = 0.0085;
const MAX_FLICK_SPEED = 9.0;
const CRUMB_INTERVAL_MS = 70;
const CM_PER_WORLD_UNIT = 10;

function finiteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function randomSeed() {
  try {
    if (globalThis.crypto?.getRandomValues) {
      const values = new Uint32Array(1);
      globalThis.crypto.getRandomValues(values);
      return values[0] || 1;
    }
  } catch {
    // Use the portable fallback below.
  }
  return ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
}

function showWebGLFallback(canvas) {
  const messages = {
    zh: '这个浏览器暂不支持 WebGL2。请换用最新版 Chrome、Edge 或 Safari，再来剥土豆。',
    en: 'This browser does not support WebGL2 yet. Please try a recent version of Chrome, Edge, or Safari.',
    ja: 'このブラウザは WebGL2 に対応していません。最新の Chrome・Edge・Safari でお試しください。',
    ko: '이 브라우저는 WebGL2를 지원하지 않습니다. 최신 Chrome, Edge 또는 Safari를 이용해 주세요.',
  };
  const message = document.createElement('div');
  message.className = 'webgl-fallback';
  message.setAttribute('role', 'status');
  message.setAttribute('aria-live', 'polite');
  message.textContent = messages[getLang()] || messages.zh;
  Object.assign(message.style, {
    position: 'fixed',
    inset: '0',
    display: 'grid',
    placeItems: 'center',
    padding: '32px',
    boxSizing: 'border-box',
    background: '#d8bc93',
    color: '#3a2414',
    font: '800 18px/1.6 "PingFang SC", "Hiragino Sans GB", system-ui, sans-serif',
    textAlign: 'center',
    zIndex: '9999',
  });
  if (canvas) canvas.hidden = true;
  document.body.append(message);
}

function boot() {
  const canvas = document.getElementById('c');
  if (!canvas) {
    console.error('[Peel the Potato] Missing #c canvas.');
    return;
  }

  let gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      depth: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
      premultipliedAlpha: false,
    });
  } catch {
    gl = null;
  }
  if (!gl) {
    showWebGLFallback(canvas);
    return;
  }

  const el = (id) => document.getElementById(id);
  const ui = {
    canvas,
    pct: el('pct'),
    hint: el('hint'),
    kinds: el('kinds'),
    tops: el('tops'),
    quick: el('quick'),
    new: el('new'),
    all: el('all'),
    count: el('cnt'),
    brag: el('brag'),
    zin: el('zin'),
    zout: el('zout'),
    mute: el('mute'),
    lang: el('lang'),
    shelf: el('shelf'),
    grid: el('grid'),
    shelfClose: el('shut'),
    clearShelf: el('clearShelf'),
    card: el('card'),
    pic: el('pic'),
    cardShare: el('bshare'),
    cardSave: el('bsave'),
    cardClose: el('bshut'),
    cardMessage: el('bmsg'),
  };

  const stage = createStageRenderer(gl);
  const peelSys = createPeelSystem(gl);
  const toppingsSys = createToppingsRenderer(gl);
  const audio = createAsmrAudio();
  const fx = createFxParticles(gl);
  const haptics = createHaptics();
  const stripMeter = createStripMeter();
  let potatoModel = createPotatoModel(gl);

  let varietyIdx = 0;
  let currentSpecimen = null;
  let currentPeelGrade = null;
  let longestStripCm = 0;
  let peeledPct = 0;
  let completed = false;
  let rotation = quat.fromAxisAngle([0, 1, 0], INITIAL_TILT_RAD);
  let rotMat = m4.fromQuat(rotation);
  let rotVelX = 0;
  let rotVelY = 0;
  let targetZoom = DEFAULT_ZOOM;
  let currentZoom = DEFAULT_ZOOM;
  let camera = null;
  let canvasAspect = 1;
  let lastDpr = 1;
  let potatoStartedAt = performance.now();
  let peelElapsedSec = 0;
  let hasRotated = false;
  let lastShelfEntryId = null;
  let potatoGeneration = 0;
  let trayGeneration = 0;
  let trayAnimations = [];
  let bragBusy = false;

  const pointers = new Map();
  let pinchZoom = { isPinching: () => false };
  let mode = 'idle';
  let activePointerId = null;
  let pendingPeel = null;
  let peelLastWorld = null;
  let peelPlaneNormal = [0, 0, 1];
  let flickVelWorld = [0, 0, 0];
  let lastPeelMotionAt = 0;
  let lastRustleAt = 0;
  let lastCrumbAt = 0;

  function callAudio(name, ...args) {
    try {
      const fn = audio?.[name];
      if (typeof fn === 'function') return fn(...args);
    } catch {
      // Audio is enhancement-only; a blocked AudioContext must never stop play.
    }
    return undefined;
  }

  function unlockAudio() {
    try {
      Promise.resolve(callAudio('unlock')).catch(() => {});
    } catch {
      // Some browsers return a thenable that rejects after the gesture ends.
    }
  }

  function isAudioMuted() {
    try {
      return Boolean(audio?.isMuted?.());
    } catch {
      return Boolean(ui.mute?.classList.contains('muted'));
    }
  }

  function syncHaptics() {
    try {
      haptics.setEnabled(!isAudioMuted());
    } catch {
      // Haptics are enhancement-only and must never interrupt play.
    }
  }

  function pulseHaptic(name, ...args) {
    try {
      return haptics?.[name]?.(...args);
    } catch {
      // Unsupported vibration APIs are harmless no-ops.
    }
    return false;
  }

  function readPeeledPercent() {
    try {
      const value = Number(getPeeledPercent(potatoModel));
      if (Number.isFinite(value)) return clamp(value, 0, 100);
    } catch {
      // Fall back to the model's public state for compatibility.
    }
    return clamp(finiteNumber(potatoModel?.peeledPercent), 0, 100);
  }

  function getToppingIds() {
    try {
      const ids = getActiveToppingIds(toppingsSys);
      if (Array.isArray(ids)) return ids.slice();
    } catch {
      // Fall back to common renderer state shapes.
    }
    const lists = [toppingsSys?.toppings, toppingsSys?.active, toppingsSys?.items];
    for (const list of lists) {
      if (!Array.isArray(list)) continue;
      return list.map((item) => (
        item?.toppingIdx ?? item?.index ?? item?.idx ?? item?.id ?? item
      )).filter((value) => value != null);
    }
    return [];
  }

  function getPeelScrapCount() {
    try {
      const shadows = getTableShadowPoints(peelSys);
      if (Array.isArray(shadows) && shadows.length) return shadows.length;
    } catch {
      // Fall back to the physics-system scrap list.
    }
    for (const key of ['scraps', 'detached', 'pieces', 'peels']) {
      if (Array.isArray(peelSys?.[key])) return peelSys[key].length;
    }
    return clamp(finiteNumber(peelSys?.scrapCount), 0, 36);
  }

  function getPotatoShadow() {
    const info = potatoModel?.shadowInfo || {};
    const bounds = potatoModel?.bounds || {};
    const min = bounds.min || [];
    const max = bounds.max || [];
    const sizeX = finiteNumber(max[0]) - finiteNumber(min[0]);
    const sizeZ = finiteNumber(max[2]) - finiteNumber(min[2]);
    const variety = VARIETIES[varietyIdx] || VARIETIES[0];
    const rx = finiteNumber(info.rx, sizeX > 0 ? sizeX * 0.5 : variety.elongation * 0.80);
    const rz = finiteNumber(info.rz, sizeZ > 0 ? sizeZ * 0.5 : 0.62);
    const localX = [rotMat[0], rotMat[1], rotMat[2]];
    return {
      x: finiteNumber(info.x, POTATO_CENTER[0]),
      z: finiteNumber(info.z, POTATO_CENTER[2]),
      rx: Math.max(0.01, rx),
      rz: Math.max(0.01, rz),
      angle: Math.atan2(localX[2], localX[0]),
    };
  }

  function getPeelShadows() {
    try {
      const points = getTableShadowPoints(peelSys);
      if (Array.isArray(points)) return points.slice(0, 36);
    } catch {
      // The stage also accepts an empty shadow list.
    }
    return [];
  }

  function updateCamera() {
    const aspect = Math.max(0.1, canvasAspect);
    const portraitFactor = aspect < 0.95 ? clamp(aspect / 0.95, 0.50, 1.0) : 1.0;
    const effectiveZoom = currentZoom * portraitFactor;
    camera = createCamera(aspect, effectiveZoom);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, rect.width || canvas.clientWidth || window.innerWidth || 1);
    const cssHeight = Math.max(1, rect.height || canvas.clientHeight || window.innerHeight || 1);
    const dpr = Math.min(2, Math.max(0.5, finiteNumber(window.devicePixelRatio, 1)));
    const width = Math.max(1, Math.round(cssWidth * dpr));
    const height = Math.max(1, Math.round(cssHeight * dpr));
    lastDpr = dpr;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    canvasAspect = width / height;
    gl.viewport(0, 0, width, height);
    updateCamera();
  }

  function renderFrame(time, dt) {
    if (!camera) updateCamera();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.85, 0.74, 0.58, 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);

    // Frozen render order: table -> potato -> peels -> toppings -> steam.
    stage.drawTable(camera, SUN_DIR, getPotatoShadow(), getPeelShadows(), time);
    drawPotato(gl, potatoModel, camera, rotMat, SUN_DIR, time);
    drawPeels(gl, peelSys, camera, potatoModel, rotMat, SUN_DIR, time);
    drawToppings(gl, toppingsSys, camera, rotMat, SUN_DIR, time);
    drawFx(gl, fx, camera, time);
    stage.drawSteam(camera, peeledPct, dt, time);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function captureShelfSnapshot() {
    renderFrame(performance.now() / 1000, 0);
    try {
      gl.finish();
    } catch {
      // Capture remains valid with preserveDrawingBuffer on all WebGL2 targets.
    }

    // Shelf entries are thumbnails, not full-resolution masters. Keeping the
    // long edge at 720 px avoids exhausting localStorage after a few potatoes.
    const scale = Math.min(1, 720 / Math.max(1, canvas.width, canvas.height));
    const snapshot = document.createElement('canvas');
    snapshot.width = Math.max(1, Math.round(canvas.width * scale));
    snapshot.height = Math.max(1, Math.round(canvas.height * scale));
    const ctx = snapshot.getContext('2d');
    if (!ctx) return canvas.toDataURL('image/jpeg', 0.9);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, snapshot.width, snapshot.height);
    return snapshot.toDataURL('image/jpeg', 0.9);
  }

  function updateShelfBadge(count) {
    if (!ui.count) return;
    const nextCount = Number.isFinite(count) ? count : loadShelf().length;
    ui.count.textContent = String(nextCount);
    ui.count.dataset.count = String(nextCount);
    ui.count.hidden = nextCount === 0;
  }

  function updateHint() {
    if (!ui.hint) return;
    ui.hint.textContent = t(completed ? 'hintDone' : hasRotated ? 'hintRotate' : 'hintStart');
  }

  function updatePercent() {
    if (!ui.pct) return;
    ui.pct.textContent = `${Math.round(clamp(peeledPct, 0, 100))}%`;
  }

  function updateVarietyButtons() {
    for (let i = 0; i < VARIETIES.length; i += 1) {
      const button = el(`s${i}`);
      if (!button) continue;
      const active = i === varietyIdx;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function updateToppingButtons() {
    const active = new Set(getToppingIds().map(String));
    for (let i = 0; i < TOPPINGS.length; i += 1) {
      const button = el(`t${i}`);
      if (!button) continue;
      const used = active.has(String(i))
        || active.has(String(TOPPINGS[i].id))
        || active.has(String(TOPPINGS[i].key));
      button.classList.toggle('active', used);
      button.setAttribute('aria-pressed', used ? 'true' : 'false');
    }
  }

  function cancelTrayAnimations() {
    trayGeneration += 1;
    for (const animation of trayAnimations) {
      try {
        animation.cancel();
      } catch {
        // Already-finished animations are harmless.
      }
    }
    trayAnimations = [];
  }

  function showKindsTray() {
    cancelTrayAnimations();
    if (ui.tops) {
      ui.tops.hidden = true;
      ui.tops.setAttribute('aria-hidden', 'true');
    }
    if (ui.kinds) {
      ui.kinds.hidden = false;
      ui.kinds.removeAttribute('aria-hidden');
    }
  }

  function showToppingsTray() {
    if (!ui.kinds || !ui.tops) {
      if (ui.kinds) ui.kinds.hidden = true;
      if (ui.tops) ui.tops.hidden = false;
      return;
    }
    cancelTrayAnimations();
    const generation = trayGeneration;
    ui.kinds.hidden = false;
    ui.tops.hidden = false;
    ui.kinds.removeAttribute('aria-hidden');
    ui.tops.removeAttribute('aria-hidden');

    const canAnimate = typeof ui.kinds.animate === 'function' && typeof ui.tops.animate === 'function';
    if (!canAnimate) {
      ui.kinds.hidden = true;
      ui.kinds.setAttribute('aria-hidden', 'true');
      return;
    }

    const kindsAnimation = ui.kinds.animate(
      [
        { opacity: 1, transform: 'translateY(0) scale(1)' },
        { opacity: 0, transform: 'translateY(8px) scale(0.985)' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
    );
    const topsAnimation = ui.tops.animate(
      [
        { opacity: 0, transform: 'translateY(10px) scale(0.985)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ],
      { duration: 280, delay: 70, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
    );
    trayAnimations = [kindsAnimation, topsAnimation];
    kindsAnimation.finished.then(() => {
      if (generation === trayGeneration && completed) {
        ui.kinds.hidden = true;
        ui.kinds.setAttribute('aria-hidden', 'true');
      }
    }).catch(() => {});
  }

  function saveCompletedSnapshot() {
    try {
      const dataUrl = captureShelfSnapshot();
      const seed = finiteNumber(potatoModel?.seed, randomSeed());
      const saved = saveToShelf({
        dataUrl,
        varietyKey: VARIETIES[varietyIdx].id,
        peeledPct: 100,
        toppings: [],
        seed,
      });
      const shelf = loadShelf();
      lastShelfEntryId = saved?.id
        || shelf.find((entry) => entry.seed === seed && entry.varietyKey === VARIETIES[varietyIdx].key)?.id
        || null;
      updateShelfBadge(shelf.length);
    } catch (error) {
      console.warn('[Peel the Potato] Shelf snapshot could not be saved.', error);
    }
  }

  function completePotato() {
    if (completed) return;
    completed = true;
    peeledPct = 100;
    peelElapsedSec = Math.max(0, (performance.now() - potatoStartedAt) / 1000);
    currentPeelGrade = computePeelGrade({
      peeledPct,
      elapsedSec: peelElapsedSec,
      scrapCount: getPeelScrapCount(),
      longestStrip: longestStripCm / CM_PER_WORLD_UNIT,
      specimen: currentSpecimen,
    });
    emitCompleteCelebration(fx, [0, 0.30, 0]);
    pulseHaptic('complete');
    updatePercent();
    updateHint();
    if (ui.brag) ui.brag.disabled = false;
    showToppingsTray();
    callAudio('playCompleteChime');
    saveCompletedSnapshot();
  }

  function updatePeelProgress() {
    if (completed) {
      peeledPct = 100;
      updatePercent();
      return;
    }
    peeledPct = readPeeledPercent();
    updatePercent();
    if (peeledPct >= PEEL_COMPLETE_THRESHOLD) completePotato();
  }

  function refreshLatestShelfThumbnail() {
    if (!lastShelfEntryId) return;
    try {
      const dataUrl = captureShelfSnapshot();
      const shelf = loadShelf();
      let changed = false;
      const next = shelf.map((entry) => {
        if (entry.id !== lastShelfEntryId) return entry;
        changed = true;
        return {
          ...entry,
          dataUrl,
          peeledPct: 100,
          toppings: getToppingIds(),
        };
      });
      if (!changed) return;
      globalThis.localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify(next));
      if (typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('potato-shelf-change', {
          detail: { count: next.length },
        }));
      }
      if (ui.shelf?.open && ui.grid) {
        renderShelfDialog(ui.shelf, ui.grid, ui.count, () => {});
      }
    } catch {
      // A full/blocked localStorage should never interrupt topping play.
    }
  }

  function cameraAxes() {
    const view = camera?.view;
    if (!view) return { right: [1, 0, 0], up: [0, 1, 0] };
    return {
      right: v3.norm([view[0], view[4], view[8]]),
      up: v3.norm([view[1], view[5], view[9]]),
    };
  }

  function applyRotation(axis, angle) {
    if (!Number.isFinite(angle) || Math.abs(angle) < 1e-7) return;
    const delta = quat.fromAxisAngle(axis, angle);
    rotation = quat.norm(quat.multiply(delta, rotation));
    rotMat = m4.fromQuat(rotation);
  }

  function rotateByCameraDelta(deltaX, deltaY) {
    const axes = cameraAxes();
    applyRotation(axes.right, deltaY * ROTATE_GAIN);
    applyRotation(axes.up, deltaX * ROTATE_GAIN);
  }

  function stepInertia(dt) {
    if (mode === 'rotate' || mode === 'pinch') return;
    const axes = cameraAxes();
    if (Math.abs(rotVelX) > 0.001 || Math.abs(rotVelY) > 0.001) {
      applyRotation(axes.right, rotVelX * dt);
      applyRotation(axes.up, rotVelY * dt);
    }
    const damping = Math.exp(-7.8 * Math.max(0, dt));
    rotVelX *= damping;
    rotVelY *= damping;
    if (Math.abs(rotVelX) < 0.002) rotVelX = 0;
    if (Math.abs(rotVelY) < 0.002) rotVelY = 0;
  }

  function screenRay(clientX, clientY) {
    if (!camera) updateCamera();
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) / Math.max(1, rect.width);
    const y = (clientY - rect.top) / Math.max(1, rect.height);
    return camera.screenToRay(x * 2 - 1, 1 - y * 2);
  }

  function hitWorldPoint(hit) {
    if (Array.isArray(hit)) return hit;
    if (Array.isArray(hit?.worldPos)) return hit.worldPos;
    if (Array.isArray(hit?.localPos)) {
      return v3.add(POTATO_CENTER, m4.transformPoint(rotMat, hit.localPos));
    }
    return null;
  }

  function pointOnPeelPlane(ray) {
    if (!peelLastWorld) return null;
    const denominator = v3.dot(ray.dir, peelPlaneNormal);
    if (Math.abs(denominator) < 1e-5) return null;
    const distance = v3.dot(v3.sub(peelLastWorld, ray.origin), peelPlaneNormal) / denominator;
    if (distance <= 0 || distance > 30) return null;
    return v3.add(ray.origin, v3.scale(ray.dir, distance));
  }

  function setMode(nextMode) {
    mode = nextMode;
    canvas.style.cursor = nextMode === 'idle' ? 'grab' : 'grabbing';
  }

  function startRotate(event) {
    setMode('rotate');
    activePointerId = event.pointerId;
    rotVelX = 0;
    rotVelY = 0;
    hasRotated = true;
    updateHint();
  }

  let pendingPeelMove = null;

  function flushPendingPeelMove() {
    if (!pendingPeelMove || mode !== 'peel' || completed) {
      pendingPeelMove = null;
      return;
    }
    const move = pendingPeelMove;
    pendingPeelMove = null;
    processPeelMove(move.clientX, move.clientY, move.dt, move.now);
  }

  function processPeelMove(clientX, clientY, dt, now) {
    if (mode !== 'peel' || completed) return;
    const ray = screenRay(clientX, clientY);
    let hit = null;
    try {
      hit = raycastPotato(potatoModel, ray.origin, ray.dir, rotMat);
    } catch {
      // The view-aligned plane keeps a peel smooth if raycasting misses.
    }
    let worldPoint = hitWorldPoint(hit) || pointOnPeelPlane(ray);
    if (!worldPoint || !peelLastWorld) return;

    let deltaWorld = v3.sub(worldPoint, peelLastWorld);
    const deltaLength = v3.len(deltaWorld);
    const maxStep = 0.72;
    if (deltaLength > maxStep) {
      deltaWorld = v3.scale(deltaWorld, maxStep / deltaLength);
      if (!hit) worldPoint = v3.add(peelLastWorld, deltaWorld);
    }
    if (v3.len(deltaWorld) < 1e-5) return;

    const instantVelocity = v3.scale(deltaWorld, 1 / Math.max(0.008, dt));
    flickVelWorld = v3.lerp(flickVelWorld, instantVelocity, 0.58);
    const flickSpeed = v3.len(flickVelWorld);
    if (flickSpeed > MAX_FLICK_SPEED) {
      flickVelWorld = v3.scale(flickVelWorld, MAX_FLICK_SPEED / flickSpeed);
    }
    lastPeelMotionAt = now;
    peelLastWorld = worldPoint;

    const previousStripCm = finiteNumber(peelSys?.active?.length) * CM_PER_WORLD_UNIT;
    let peelUpdated = false;
    let peelDetached = false;
    let peeledDelta = 0;
    let peelReengaged = false;
    try {
      const peelResult = updatePeel(peelSys, gl, hit || worldPoint, deltaWorld, potatoModel, rotMat, audio);
      peelUpdated = Boolean(peelResult?.active) || Boolean(peelResult?.detached);
      peelDetached = peelResult?.detached === true;
      peeledDelta = finiteNumber(peelResult?.peeledDelta);
      peelReengaged = peelResult?.reengaged === true;
    } catch (error) {
      console.warn('[Peel the Potato] Peel update failed.', error);
    }

    const activeStripCm = finiteNumber(peelSys?.active?.length) * CM_PER_WORLD_UNIT;
    const stripCm = Math.max(previousStripCm, activeStripCm);
    if (stripCm > longestStripCm) longestStripCm = stripCm;
    if (peelSys?.active) {
      stripMeter.update(stripCm, clientX, clientY);
    } else {
      stripMeter.hide();
    }

    if (peelReengaged) {
      pulseHaptic('grab');
      callAudio('playGrabSkin');
    }
    if (peelUpdated && peeledDelta > 0.001 && now - lastCrumbAt >= CRUMB_INTERVAL_MS) {
      const fallbackNormal = v3.norm(v3.sub(worldPoint, POTATO_CENTER));
      const localNormal = hit?.localNormal || peelSys?.active?.normal || fallbackNormal;
      const worldNormal = hit?.worldNormal || m4.transformDir(rotMat, localNormal);
      emitPeelCrumbs(fx, worldPoint, worldNormal, varietyIdx, peeledDelta > 0.12 ? 3 : 1);
      pulseHaptic('tearTick');
      lastCrumbAt = now;
    }
    if (peelDetached) pulseHaptic('flick');
    updatePeelProgress();
  }

  function startPeel(event, hit) {
    pendingPeel = null;
    pendingPeelMove = null;
    const started = beginPeel(peelSys, hit, potatoModel, rotMat);
    if (started === false) {
      startRotate(event);
      return;
    }
    setMode('peel');
    activePointerId = event.pointerId;
    peelLastWorld = hitWorldPoint(hit);
    peelPlaneNormal = v3.norm(v3.sub(camera.eye, camera.target));
    flickVelWorld = [0, 0, 0];
    lastPeelMotionAt = performance.now();
    lastCrumbAt = 0;
    stripMeter.update(finiteNumber(peelSys?.active?.length) * CM_PER_WORLD_UNIT, event.clientX, event.clientY);
    pulseHaptic('grab');
    callAudio('playGrabSkin');
    updatePeelProgress();
  }

  function endActivePeel(cancelled = false) {
    if (mode !== 'peel') return;
    if (!cancelled) flushPendingPeelMove();
    else pendingPeelMove = null;
    const now = performance.now();
    const idleFor = Math.max(0, (now - lastPeelMotionAt) / 1000 - 0.08);
    const flick = cancelled || idleFor > 0
      ? v3.scale(flickVelWorld, Math.exp(-idleFor * 14))
      : flickVelWorld;
    let detached = false;
    try {
      detached = endPeel(peelSys, flick, potatoModel, rotMat, audio) === true;
    } catch (error) {
      console.warn('[Peel the Potato] Could not end peel cleanly.', error);
    }
    if (!cancelled && detached && v3.len(flick) > 0.25) pulseHaptic('flick');
    callAudio('stopPeelScrape');
    stripMeter.hide();
    peelLastWorld = null;
    flickVelWorld = [0, 0, 0];
    activePointerId = null;
    setMode('idle');
  }

  function beginPinch() {
    endActivePeel(true);
    pendingPeel = null;
    if (pointers.size < 2) return;
    rotVelX = 0;
    rotVelY = 0;
    setMode('pinch');
  }

  function onPointerDown(event) {
    if (event.button !== 0 && event.button !== 2) return;
    if (pointers.size >= 2 && !pointers.has(event.pointerId)) return;
    event.preventDefault();
    unlockAudio();
    try {
      canvas.focus({ preventScroll: true });
    } catch {
      canvas.focus();
    }
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is an enhancement; window-level up handling still works.
    }

    const now = performance.now();
    pointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: now,
      button: event.button,
    });

    if (pointers.size === 2) {
      beginPinch();
      return;
    }

    rotVelX = 0;
    rotVelY = 0;
    const ray = screenRay(event.clientX, event.clientY);
    let hit = null;
    try {
      hit = raycastPotato(potatoModel, ray.origin, ray.dir, rotMat);
    } catch (error) {
      console.warn('[Peel the Potato] Potato raycast failed; rotating instead.', error);
    }

    const wantsPeel = event.button !== 2
      && !completed
      && hit
      && (!hit.isPeeled || hit.nearEdge === true);
    if (wantsPeel) {
      // Defer the actual skin mark until the first move. A second finger can
      // still turn this gesture into a clean pinch without peeling a spot.
      pendingPeel = { pointerId: event.pointerId, hit };
      activePointerId = event.pointerId;
      setMode('peel-pending');
    } else startRotate(event);
  }

  function onPointerMove(event) {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    event.preventDefault();
    const now = performance.now();
    const dx = event.clientX - pointer.lastX;
    const dy = event.clientY - pointer.lastY;
    const dt = Math.max(0.008, (now - pointer.lastTime) / 1000);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;
    pointer.lastTime = now;

    if (pinchZoom.isPinching()) {
      if (mode !== 'pinch') beginPinch();
      return;
    }

    if (mode === 'pinch') {
      return;
    }

    if (mode === 'peel-pending' && event.pointerId === activePointerId) {
      const pending = pendingPeel;
      if (!pending || pending.pointerId !== event.pointerId) return;
      startPeel(event, pending.hit);
    }

    if (mode === 'rotate' && event.pointerId === activePointerId) {
      rotateByCameraDelta(dx, dy);
      const velocityX = clamp((dy * ROTATE_GAIN) / dt, -8, 8);
      const velocityY = clamp((dx * ROTATE_GAIN) / dt, -8, 8);
      rotVelX += (velocityX - rotVelX) * 0.42;
      rotVelY += (velocityY - rotVelY) * 0.42;
      const speed = Math.hypot(dx, dy) / dt;
      if (now - lastRustleAt > 45 && speed > 0.01) {
        callAudio('playRotateRustle', clamp(speed / 900, 0.04, 1));
        lastRustleAt = now;
      }
      return;
    }

    if (mode !== 'peel' || event.pointerId !== activePointerId || completed) return;

    // Coalesce high-frequency pointermove events to one raycast + mask upload per animation frame,
    // eliminating main-thread input backlog ("sticky" lag on 120Hz trackpads / gaming mice).
    pendingPeelMove = {
      clientX: event.clientX,
      clientY: event.clientY,
      dt: pendingPeelMove ? pendingPeelMove.dt + dt : dt,
      now,
    };
  }

  function finishPointer(event, cancelled = false) {
    if (!pointers.has(event.pointerId)) return;
    event.preventDefault();
    pointers.delete(event.pointerId);
    if (cancelled) {
      rotVelX = 0;
      rotVelY = 0;
    }
    try {
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Capture may already have been released by the browser.
    }

    if (mode === 'peel' && event.pointerId === activePointerId) {
      endActivePeel(cancelled);
    } else if (mode === 'peel-pending' && event.pointerId === activePointerId) {
      pendingPeel = null;
      activePointerId = null;
      setMode('idle');
    }

    if (pointers.size === 0) {
      activePointerId = null;
      setMode('idle');
      return;
    }

    if (pointers.size === 1) {
      const [id, pointer] = [...pointers.entries()][0];
      activePointerId = id;
      pointer.lastX = pointer.x;
      pointer.lastY = pointer.y;
      pointer.lastTime = performance.now();
      rotVelX = 0;
      rotVelY = 0;
      setMode(cancelled ? 'idle' : 'rotate');
      if (!cancelled) {
        hasRotated = true;
        updateHint();
      }
    }
  }

  function onPointerUp(event) {
    finishPointer(event, false);
  }

  function onPointerCancel(event) {
    finishPointer(event, true);
  }

  function onWheel(event) {
    event.preventDefault();
    unlockAudio();
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? window.innerHeight : 1;
    const delta = finiteNumber(event.deltaY) * unit;
    targetZoom = clamp(targetZoom * Math.exp(-delta * 0.00115), MIN_ZOOM, MAX_ZOOM);
  }

  function zoomBy(factor) {
    unlockAudio();
    targetZoom = clamp(targetZoom * factor, MIN_ZOOM, MAX_ZOOM);
  }

  function drawQuickPeelIcon() {
    const quickCanvas = ui.quick?.querySelector('canvas');
    if (!quickCanvas) return;
    if (!quickCanvas.width) quickCanvas.width = 99;
    if (!quickCanvas.height) quickCanvas.height = 99;
    const ctx = quickCanvas.getContext('2d');
    if (!ctx) return;
    const w = quickCanvas.width;
    const h = quickCanvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.52);
    ctx.scale(w / 99, h / 99);
    ctx.rotate(-0.28);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.fillStyle = 'rgba(72, 42, 19, 0.16)';
    ctx.beginPath();
    ctx.ellipse(2, 24, 31, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    const skin = ctx.createLinearGradient(0, -22, 0, 22);
    skin.addColorStop(0, '#b97735');
    skin.addColorStop(1, '#6f3d20');
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    const flesh = ctx.createLinearGradient(0, -14, 0, 14);
    flesh.addColorStop(0, '#ffe8a0');
    flesh.addColorStop(1, '#e8b947');
    ctx.fillStyle = flesh;
    ctx.beginPath();
    ctx.ellipse(-5, -1, 21, 14, -0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(102, 55, 23, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-27, -5);
    ctx.quadraticCurveTo(-18, -13, -7, -10);
    ctx.moveTo(8, 12);
    ctx.quadraticCurveTo(18, 9, 27, 4);
    ctx.stroke();

    ctx.fillStyle = '#9b5728';
    ctx.beginPath();
    ctx.moveTo(23, 8);
    ctx.bezierCurveTo(38, 4, 42, 19, 32, 27);
    ctx.bezierCurveTo(25, 32, 18, 26, 20, 19);
    ctx.bezierCurveTo(22, 14, 28, 15, 23, 8);
    ctx.fill();
    ctx.strokeStyle = '#e5b76d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(25, 11);
    ctx.quadraticCurveTo(35, 12, 31, 23);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#c85a1c';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(76, 20);
    ctx.lineTo(76, 35);
    ctx.moveTo(69, 27);
    ctx.lineTo(83, 27);
    ctx.stroke();
    ctx.restore();
  }

  function renderThumbnails() {
    for (let i = 0; i < VARIETIES.length; i += 1) {
      const button = el(`s${i}`);
      const thumb = button?.querySelector('canvas');
      if (!thumb) continue;
      if (!thumb.width) thumb.width = 90;
      if (!thumb.height) thumb.height = 90;
      try {
        renderVarietyThumbnail(i, thumb);
      } catch (error) {
        console.warn(`[Peel the Potato] Variety thumbnail ${i} failed.`, error);
      }
    }
    for (let i = 0; i < TOPPINGS.length; i += 1) {
      const button = el(`t${i}`);
      const thumb = button?.querySelector('canvas');
      if (!thumb) continue;
      if (!thumb.width) thumb.width = 99;
      if (!thumb.height) thumb.height = 99;
      try {
        renderToppingThumbnail(i, thumb);
      } catch (error) {
        console.warn(`[Peel the Potato] Topping thumbnail ${i} failed.`, error);
      }
    }
    drawQuickPeelIcon();
  }

  function spawnPotato(requestedVariety = varietyIdx, options = {}) {
    const parsed = Number(requestedVariety);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed < VARIETIES.length) {
      varietyIdx = parsed;
    }
    potatoGeneration += 1;
    cancelTrayAnimations();
    pointers.clear();
    activePointerId = null;
    pendingPeel = null;
    if (mode === 'peel') callAudio('stopPeelScrape');
    setMode('idle');
    rotation = quat.fromAxisAngle([0, 1, 0], INITIAL_TILT_RAD);
    rotMat = m4.fromQuat(rotation);
    rotVelX = 0;
    rotVelY = 0;
    targetZoom = DEFAULT_ZOOM;
    currentZoom = DEFAULT_ZOOM;
    hasRotated = false;
    completed = false;
    lastShelfEntryId = null;
    peelElapsedSec = 0;
    potatoStartedAt = performance.now();

    const seed = randomSeed();
    try {
      const generated = generatePotato(potatoModel, varietyIdx, seed);
      if (generated && generated !== potatoModel) potatoModel = generated;
      resetPeels(peelSys);
      resetToppings(toppingsSys);
      currentSpecimen = rollSpecimen(seed);
      currentPeelGrade = null;
      longestStripCm = 0;
      lastCrumbAt = 0;
      resetFx(fx);
      stripMeter.hide();
    } catch (error) {
      console.error('[Peel the Potato] Could not generate a fresh potato.', error);
      throw error;
    }

    peeledPct = readPeeledPercent();
    updatePercent();
    updateHint();
    updateVarietyButtons();
    updateToppingButtons();
    showKindsTray();
    if (ui.brag) ui.brag.disabled = true;
    resize();
    if (currentSpecimen && currentSpecimen.rarity !== 'N') {
      const lang = getLang();
      const specimenName = currentSpecimen.name?.[lang] || currentSpecimen.name?.en || currentSpecimen.id;
      showCozyToast(`${currentSpecimen.rarity} · ${specimenName}`);
    }
    if (options.sound !== false) callAudio('playNewPotato');
    return varietyIdx;
  }

  function emitQuickPeelCrumbs() {
    const localCenter = potatoModel?.crackCenterLocal || [0, 0, 0];
    const worldCenter = v3.add(POTATO_CENTER, m4.transformPoint(rotMat, localCenter));
    const worldNormal = v3.norm(v3.sub(worldCenter, POTATO_CENTER));
    emitPeelCrumbs(fx, worldCenter, worldNormal, varietyIdx, 18);
  }

  function quickPeel() {
    if (completed) return peeledPct;
    unlockAudio();
    try {
      const result = triggerQuickPeel(peelSys, gl, potatoModel, rotMat, audio);
      if (result?.then) {
        Promise.resolve(result).then(() => {
          emitQuickPeelCrumbs();
          updatePeelProgress();
        }).catch((error) => {
          console.warn('[Peel the Potato] Quick peel failed.', error);
        });
      } else {
        emitQuickPeelCrumbs();
      }
    } catch (error) {
      console.warn('[Peel the Potato] Quick peel failed.', error);
    }
    callAudio('stopPeelScrape');
    updatePeelProgress();
    return peeledPct;
  }

  function placeTopping(index) {
    const toppingIdx = Number(index);
    if (!completed || !Number.isInteger(toppingIdx) || toppingIdx < 0 || toppingIdx >= TOPPINGS.length) {
      return false;
    }
    unlockAudio();
    try {
      addTopping(toppingsSys, toppingIdx, potatoModel, rotMat);
      emitToppingBurst(fx, [0, 0.45, 0], toppingIdx, 14);
      pulseHaptic('topping');
      callAudio('playToppingDrop', toppingIdx);
      updateToppingButtons();
      const generation = potatoGeneration;
      refreshLatestShelfThumbnail();
      window.setTimeout(() => {
        if (generation === potatoGeneration && completed) refreshLatestShelfThumbnail();
      }, 480);
      return true;
    } catch (error) {
      console.warn('[Peel the Potato] Topping could not be added.', error);
      return false;
    }
  }

  function openShelf() {
    unlockAudio();
    try {
      renderShelfDialog(ui.shelf, ui.grid, ui.count, () => {});
      if (ui.shelf) {
        if (!ui.shelf.open) ui.shelf.showModal();
      }
    } catch (error) {
      console.warn('[Peel the Potato] Shelf dialog could not be opened.', error);
    }
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  async function openBrag() {
    if (!completed || bragBusy) return;
    unlockAudio();
    bragBusy = true;
    if (ui.brag) ui.brag.disabled = true;
    const generation = potatoGeneration;
    try {
      renderFrame(performance.now() / 1000, 0);
      const result = await generateBragCard({
        webglCanvas: canvas,
        varietyKey: VARIETIES[varietyIdx].id,
        peeledPct: 100,
        toppings: getToppingIds(),
        elapsedSec: peelElapsedSec,
        seed: finiteNumber(potatoModel?.seed, randomSeed()),
        grade: currentPeelGrade,
        specimen: currentSpecimen,
      });
      if (generation === potatoGeneration && completed) {
        openBragDialog(
          ui.card,
          ui.pic,
          ui.cardShare,
          ui.cardSave,
          ui.cardMessage,
          result,
        );
      }
    } catch (error) {
      console.warn('[Peel the Potato] Brag card could not be generated.', error);
      if (ui.cardMessage) ui.cardMessage.textContent = t('shareFailed');
    } finally {
      bragBusy = false;
      if (ui.brag) ui.brag.disabled = !completed;
    }
  }

  function updateMuteButton() {
    if (!ui.mute) return;
    const muted = isAudioMuted();
    ui.mute.classList.toggle('muted', muted);
    ui.mute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    ui.mute.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    ui.mute.title = muted ? 'Unmute' : 'Mute';
    syncHaptics();
  }

  function toggleMute() {
    unlockAudio();
    callAudio('setMuted', !isAudioMuted());
    updateMuteButton();
  }

  function applyTranslations() {
    applyI18n(document);
    // The frozen HTML contract uses data-t/data-l; bridge those attributes
    // without destroying icon-only buttons that contain inline SVG.
    document.querySelectorAll('[data-t]').forEach((node) => {
      const key = node.getAttribute('data-t');
      const value = t(key);
      if (node.children.length === 0) node.textContent = value;
      else {
        node.setAttribute('aria-label', value);
        node.title = value;
      }
    });
    document.querySelectorAll('#lang button[data-l]').forEach((button) => {
      const active = button.getAttribute('data-l') === getLang();
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (ui.lang) ui.lang.setAttribute('aria-label', t('language'));
    updateHint();
    updateMuteButton();
  }

  function wireUi() {
    canvas.style.touchAction = 'none';
    pinchZoom = bindPinchZoom(canvas, (ratio) => {
      if (!Number.isFinite(ratio) || ratio <= 0) return;
      unlockAudio();
      targetZoom = clamp(targetZoom * ratio, MIN_ZOOM, MAX_ZOOM);
    });
    bindKeyboardShortcuts({
      onQuickPeel: quickPeel,
      onNewPotato: () => spawnPotato(varietyIdx, { sound: true }),
      onSelectVariety: (index) => spawnPotato(index, { sound: true }),
      onToggleMute: toggleMute,
      onZoom: (delta) => {
        if (!Number.isFinite(delta)) return;
        unlockAudio();
        targetZoom = clamp(targetZoom + delta, MIN_ZOOM, MAX_ZOOM);
      },
      onCloseDialogs: () => {
        closeDialog(ui.shelf);
        closeDialog(ui.card);
      },
    });
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp, { passive: false });
    canvas.addEventListener('pointercancel', onPointerCancel, { passive: false });
    canvas.addEventListener('lostpointercapture', (event) => {
      if (pointers.has(event.pointerId)) finishPointer(event, true);
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('wheel', onWheel, { passive: false });

    for (let i = 0; i < VARIETIES.length; i += 1) {
      el(`s${i}`)?.addEventListener('click', () => {
        unlockAudio();
        spawnPotato(i, { sound: true });
      });
    }
    ui.quick?.addEventListener('click', quickPeel);
    for (let i = 0; i < TOPPINGS.length; i += 1) {
      el(`t${i}`)?.addEventListener('click', () => placeTopping(i));
    }

    ui.new?.addEventListener('click', () => {
      unlockAudio();
      spawnPotato(varietyIdx, { sound: true });
    });
    ui.all?.addEventListener('click', openShelf);
    ui.brag?.addEventListener('click', openBrag);
    ui.zin?.addEventListener('click', () => zoomBy(1.12));
    ui.zout?.addEventListener('click', () => zoomBy(1 / 1.12));
    ui.mute?.addEventListener('click', toggleMute);
    ui.shelfClose?.addEventListener('click', () => closeDialog(ui.shelf));
    ui.cardClose?.addEventListener('click', () => closeDialog(ui.card));
    ui.clearShelf?.addEventListener('click', (event) => {
      event.preventDefault();
      if (clearShelf()) {
        updateShelfBadge(0);
        if (ui.shelf?.open && ui.grid) {
          renderShelfDialog(ui.shelf, ui.grid, ui.count, () => {});
        }
      }
    });

    ui.lang?.querySelectorAll('button[data-l]').forEach((button) => {
      button.addEventListener('click', () => {
        unlockAudio();
        setLang(button.getAttribute('data-l'));
        applyTranslations();
        if (ui.shelf?.open && ui.grid) {
          renderShelfDialog(ui.shelf, ui.grid, ui.count, () => {});
        }
      });
    });

    window.addEventListener('potato-shelf-change', (event) => {
      updateShelfBadge(event.detail?.count);
    });
    window.addEventListener('storage', (event) => {
      if (event.key === SHELF_STORAGE_KEY) updateShelfBadge();
    });
    window.addEventListener('resize', resize, { passive: true });
    window.visualViewport?.addEventListener('resize', resize, { passive: true });
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(resize);
      observer.observe(canvas);
    }
    window.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        endActivePeel(true);
        pendingPeel = null;
        pointers.clear();
        activePointerId = null;
        rotVelX = 0;
        rotVelY = 0;
        setMode('idle');
        callAudio('stopPeelScrape');
      }
    });
  }

  resize();
  spawnPotato(0, { sound: false });
  renderThumbnails();
  wireUi();
  applyTranslations();
  updateShelfBadge();
  updateMuteButton();
  renderFrame(performance.now() / 1000, 0);

  const testHook = {
    get peeledPct() { return peeledPct; },
    get varietyIdx() { return varietyIdx; },
    get completed() { return completed; },
    get specimen() { return currentSpecimen; },
    get peelGrade() { return currentPeelGrade; },
    get longestStripCm() { return longestStripCm; },
    get zoom() { return currentZoom; },
    get peelScrapCount() { return getPeelScrapCount(); },
    get toppingIds() { return getToppingIds(); },
    quickPeel,
    addTopping: placeTopping,
    newPotato(requestedVariety) {
      return spawnPotato(requestedVariety, { sound: true });
    },
  };
  Object.freeze(testHook);
  window.__POTATO_APP__ = testHook;

  let lastFrameAt = performance.now();
  function frame(now) {
    const dt = clamp((now - lastFrameAt) / 1000, 0, 0.05);
    lastFrameAt = now;

    flushPendingPeelMove();
    stepInertia(dt);
    stepPeels(peelSys, dt);
    stepToppings(toppingsSys, dt);
    stepFx(fx, dt);

    const dpr = Math.min(2, Math.max(0.5, finiteNumber(window.devicePixelRatio, 1)));
    if (Math.abs(dpr - lastDpr) > 0.001) resize();
    if (Math.abs(currentZoom - targetZoom) > 0.0001) {
      currentZoom += (targetZoom - currentZoom) * (1 - Math.exp(-18 * dt));
      if (Math.abs(currentZoom - targetZoom) < 0.0001) currentZoom = targetZoom;
      updateCamera();
    }

    renderFrame(now / 1000, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function startBoot() {
  try {
    boot();
  } catch (error) {
    console.error('[Peel the Potato] Initialization failed.', error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startBoot, { once: true });
} else {
  startBoot();
}
