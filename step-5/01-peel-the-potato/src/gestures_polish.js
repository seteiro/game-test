// Tactile UX helpers for Peel the Potato.
// This module intentionally has no imports or build-time dependencies.

const TEAR_TICK_INTERVAL_MS = 70;
const STRIP_THRESHOLD_CM = 4.0;
const STRIP_FADE_MS = 650;
const NO_ARG = Symbol('no-arg');

const TEXT_ENTRY_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="textbox"]',
  '[role="combobox"]',
  '[role="spinbutton"]',
].join(', ');

const DIALOG_SELECTOR = 'dialog, [role="dialog"], [aria-modal="true"]';
const SPACE_ACTIVATOR_SELECTOR = 'button, a[href], summary, [role="button"], [role="link"]';

function getDocument() {
  try {
    if (globalThis.document) return globalThis.document;
    if (globalThis.window?.document) return globalThis.window.document;
  } catch {
    // A host can expose a throwing document getter; treat it as unavailable.
  }
  return null;
}

function getWindow() {
  try {
    return globalThis.window || null;
  } catch {
    return null;
  }
}

function getNavigator() {
  try {
    return globalThis.navigator || getWindow()?.navigator || null;
  } catch {
    return null;
  }
}

function nowMs() {
  try {
    const value = globalThis.performance?.now?.();
    if (Number.isFinite(value)) return value;
  } catch {
    // Fall back to the wall clock in restricted runtimes.
  }
  return Date.now();
}

function vibrationApi() {
  const nav = getNavigator();
  if (!nav) return null;
  try {
    const vibrate = nav.vibrate;
    return typeof vibrate === 'function' ? { nav, vibrate } : null;
  } catch {
    return null;
  }
}

/**
 * Safe haptic facade. Every method is a no-op when vibration is unavailable.
 * Return values report whether a vibration request was actually invoked.
 */
export function createHaptics() {
  let enabled = true;
  let lastTearTick = -Infinity;

  const pulse = (pattern) => {
    if (!enabled) return false;
    const api = vibrationApi();
    if (!api) return false;
    try {
      // Keep the navigator receiver: some browsers enforce an illegal-invocation check.
      api.vibrate.call(api.nav, pattern);
      return true;
    } catch {
      return false;
    }
  };

  return {
    grab() {
      return pulse(6);
    },
    tearTick() {
      const now = nowMs();
      if (now - lastTearTick < TEAR_TICK_INTERVAL_MS) return false;
      if (!pulse(4)) return false;
      lastTearTick = now;
      return true;
    },
    flick() {
      return pulse(12);
    },
    complete() {
      return pulse([14, 45, 22]);
    },
    topping() {
      return pulse(8);
    },
    setEnabled(value) {
      enabled = Boolean(value);
      if (!enabled) lastTearTick = -Infinity;
      return enabled;
    },
  };
}

function eventTarget(event) {
  try {
    const path = typeof event?.composedPath === 'function' ? event.composedPath() : null;
    if (Array.isArray(path) && path.length) return path[0];
  } catch {
    // Fall through to the ordinary event target.
  }
  return event?.target || null;
}

function matchesSelector(target, selector) {
  if (!target || typeof target !== 'object') return false;
  try {
    if (typeof target.matches === 'function') return target.matches(selector);
    if (typeof target.closest === 'function') return Boolean(target.closest(selector));
  } catch {
    // Partial DOM implementations may not implement selector matching.
  }
  return false;
}

function isTextEntry(target) {
  if (!target) return false;
  if (target.isContentEditable === true) return true;
  return matchesSelector(target, TEXT_ENTRY_SELECTOR);
}

function isInDialog(target) {
  return matchesSelector(target, DIALOG_SELECTOR);
}

function hasOpenDialog(doc) {
  if (!doc) return false;
  try {
    if (typeof doc.querySelector === 'function'
      && doc.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) {
      return true;
    }
  } catch {
    // Continue with the focused-element check.
  }
  return isInDialog(doc.activeElement);
}

function keyLabel(event) {
  if (typeof event?.key === 'string' && event.key) return event.key;
  if (event?.code === 'Space') return ' ';
  return '';
}

/**
 * Bind app-wide shortcuts without stealing text entry or dialog controls.
 * Variety keys are zero-based: 1 -> 0, 2 -> 1, 3 -> 2, 4 -> 3.
 */
export function bindKeyboardShortcuts(handlers = {}) {
  const doc = getDocument();
  const win = getWindow();
  const target = doc && typeof doc.addEventListener === 'function'
    ? doc
    : (win && typeof win.addEventListener === 'function' ? win : null);

  if (!target) return () => {};

  const onKeyDown = (event) => {
    if (!event || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    const key = keyLabel(event);
    if (!key) return;

    const focused = doc?.activeElement || null;
    const from = eventTarget(event) || focused;
    const dialogContext = hasOpenDialog(doc) || isInDialog(from) || isInDialog(focused);
    const escape = key === 'Escape' || key === 'Esc';

    // Escape remains useful for closing a dialog; every other shortcut stays out of it.
    if (dialogContext) {
      if (!escape) return;
    } else if (isTextEntry(from) || (from !== focused && isTextEntry(focused))) {
      return;
    }

    const space = key === ' ' || key === 'Spacebar' || key === 'Space' || event?.code === 'Space';
    let callback = null;
    let argument = NO_ARG;
    let allowRepeat = false;

    if (space) {
      // Let a focused button/link consume its native Space activation.
      if (matchesSelector(from, SPACE_ACTIVATOR_SELECTOR)) return;
      callback = handlers?.onQuickPeel;
    } else if (key.toLowerCase() === 'r') {
      callback = handlers?.onNewPotato;
    } else if (/^[1-4]$/.test(key)) {
      callback = handlers?.onSelectVariety;
      argument = Number(key) - 1;
    } else if (key.toLowerCase() === 'm') {
      callback = handlers?.onToggleMute;
    } else if (key === '+' || key === '=') {
      callback = handlers?.onZoom;
      argument = 0.14;
      allowRepeat = true;
    } else if (key === '-' || key === '_') {
      callback = handlers?.onZoom;
      argument = -0.14;
      allowRepeat = true;
    } else if (escape) {
      callback = handlers?.onCloseDialogs;
    }

    if (typeof callback !== 'function' || (event.repeat && !allowRepeat)) return;
    if (event.cancelable !== false && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }

    if (argument === NO_ARG) callback();
    else callback(argument);
  };

  try {
    target.addEventListener('keydown', onKeyDown, false);
  } catch {
    return () => {};
  }

  let bound = true;
  return () => {
    if (!bound) return;
    bound = false;
    try {
      target.removeEventListener('keydown', onKeyDown, false);
    } catch {
      // Cleanup must never break teardown.
    }
  };
}

function pointerPosition(event, fallback = { x: 0, y: 0 }) {
  const x = Number(event?.clientX);
  const y = Number(event?.clientY);
  return {
    x: Number.isFinite(x) ? x : fallback.x,
    y: Number.isFinite(y) ? y : fallback.y,
  };
}

function pointerDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Track a two-pointer pinch and emit incremental distance ratios.
 * Capture-phase listeners keep isPinching() current before app pointer handlers run.
 */
export function bindPinchZoom(canvasEl, onZoomFactor) {
  const active = new Map();
  let previousDistance = 0;
  let touchActionChanged = false;
  let previousTouchAction = '';

  const isPinching = () => active.size === 2;

  if (!canvasEl || typeof canvasEl.addEventListener !== 'function') {
    return { isPinching, unbind() {} };
  }

  try {
    if (canvasEl.style && typeof canvasEl.style === 'object') {
      previousTouchAction = canvasEl.style.touchAction || '';
      canvasEl.style.touchAction = 'none';
      touchActionChanged = true;
    }
  } catch {
    // The tracker still works if inline styles are read-only.
  }

  const add = (type, handler) => {
    try {
      canvasEl.addEventListener(type, handler, { passive: false, capture: true });
    } catch {
      // Keep any listeners that were successfully installed.
    }
  };

  const remove = (type, handler) => {
    try {
      canvasEl.removeEventListener(type, handler, { passive: false, capture: true });
    } catch {
      // Cleanup must never break teardown.
    }
  };

  const capturePointer = (event) => {
    if (!Number.isFinite(event?.pointerId)) return;
    try {
      canvasEl.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic pointers and older browsers may reject capture.
    }
  };

  const releasePointer = (event) => {
    if (!Number.isFinite(event?.pointerId)) return;
    try {
      if (canvasEl.hasPointerCapture?.(event.pointerId)) {
        canvasEl.releasePointerCapture(event.pointerId);
      }
    } catch {
      // The browser may already have released it.
    }
  };

  const resetDistanceUnlessPinching = () => {
    if (active.size !== 2) previousDistance = 0;
  };

  const onPointerDown = (event) => {
    // A mouse cannot participate in a touch pinch; unknown pointer types remain testable.
    if (event?.pointerType === 'mouse') return;
    const id = event?.pointerId;
    if (!Number.isFinite(id)) return;

    active.set(id, pointerPosition(event));
    capturePointer(event);

    if (active.size === 2) {
      const [a, b] = active.values();
      previousDistance = pointerDistance(a, b);
    } else {
      previousDistance = 0;
    }

    if (active.size >= 2 && event.cancelable !== false && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
  };

  const onPointerMove = (event) => {
    const id = event?.pointerId;
    if (!active.has(id)) return;

    const previous = active.get(id);
    active.set(id, pointerPosition(event, previous));
    if (active.size !== 2) {
      previousDistance = 0;
      return;
    }

    const [a, b] = active.values();
    const distance = pointerDistance(a, b);
    if (!Number.isFinite(distance) || distance <= 0) {
      previousDistance = 0;
      return;
    }

    if (previousDistance > 0 && typeof onZoomFactor === 'function') {
      const ratio = distance / previousDistance;
      previousDistance = distance;
      onZoomFactor(ratio);
    } else {
      previousDistance = distance;
    }

    if (event.cancelable !== false && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
  };

  const onPointerEnd = (event) => {
    active.delete(event?.pointerId);
    releasePointer(event);
    resetDistanceUnlessPinching();
  };

  add('pointerdown', onPointerDown);
  add('pointermove', onPointerMove);
  add('pointerup', onPointerEnd);
  add('pointercancel', onPointerEnd);
  add('lostpointercapture', onPointerEnd);

  let bound = true;
  return {
    isPinching,
    unbind() {
      if (!bound) return;
      bound = false;
      remove('pointerdown', onPointerDown);
      remove('pointermove', onPointerMove);
      remove('pointerup', onPointerEnd);
      remove('pointercancel', onPointerEnd);
      remove('lostpointercapture', onPointerEnd);
      active.clear();
      previousDistance = 0;

      if (touchActionChanged) {
        try {
          if (previousTouchAction) canvasEl.style.touchAction = previousTouchAction;
          else if (typeof canvasEl.style.removeProperty === 'function') canvasEl.style.removeProperty('touch-action');
          else canvasEl.style.touchAction = previousTouchAction;
        } catch {
          // Ignore read-only or detached style objects during teardown.
        }
      }
    },
  };
}

const STRIP_METER_STYLE = {
  position: 'fixed',
  left: '0px',
  top: '0px',
  zIndex: '9999',
  pointerEvents: 'none',
  userSelect: 'none',
  margin: '0',
  padding: '7px 11px',
  border: '1px solid rgba(58, 36, 20, 0.14)',
  borderRadius: '999px',
  background: 'rgba(255, 248, 234, 0.88)',
  color: '#3a2414',
  boxShadow: '0 5px 18px rgba(74, 43, 18, 0.16)',
  backdropFilter: 'blur(6px)',
  WebkitBackdropFilter: 'blur(6px)',
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', system-ui, sans-serif",
  fontSize: '12px',
  fontWeight: '700',
  fontVariantNumeric: 'tabular-nums',
  letterSpacing: '0.02em',
  lineHeight: '1',
  whiteSpace: 'nowrap',
  boxSizing: 'border-box',
  contain: 'layout style',
  opacity: '0',
  visibility: 'hidden',
  transform: 'translate3d(-200px, -200px, 0)',
  transition: 'opacity 160ms ease, transform 80ms linear',
  willChange: 'transform, opacity',
};

function viewportSize(doc) {
  const win = getWindow();
  const width = Number(win?.innerWidth) || Number(doc?.documentElement?.clientWidth) || 0;
  const height = Number(win?.innerHeight) || Number(doc?.documentElement?.clientHeight) || 0;
  return {
    width: Number.isFinite(width) && width > 0 ? width : 0,
    height: Number.isFinite(height) && height > 0 ? height : 0,
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Floating, non-interactive strip-length readout.
 * update() is called while peeling; hide() starts the 650 ms release fade.
 */
export function createStripMeter() {
  let bestCm = 0;
  let element = null;
  let visible = false;
  let fadeTimer = null;

  const ensureElement = () => {
    if (element) return element;
    const doc = getDocument();
    if (!doc || typeof doc.createElement !== 'function') return null;
    const host = doc.body || doc.documentElement;
    if (!host || typeof host.appendChild !== 'function') return null;

    try {
      const node = doc.createElement('div');
      node.className = 'potato-strip-meter';
      node.setAttribute?.('data-strip-meter', '');
      node.setAttribute?.('aria-hidden', 'true');
      node.setAttribute?.('role', 'presentation');
      if (node.style && typeof node.style === 'object') Object.assign(node.style, STRIP_METER_STYLE);
      node.textContent = '';
      host.appendChild(node);
      element = node;
      return element;
    } catch {
      return null;
    }
  };

  const clearFadeTimer = () => {
    if (fadeTimer === null) return;
    try {
      globalThis.clearTimeout(fadeTimer);
    } catch {
      // A timer handle can already be invalid in a restricted host.
    }
    fadeTimer = null;
  };

  const place = (node, clientX, clientY) => {
    const doc = getDocument();
    const viewport = viewportSize(doc);
    const textLength = String(node.textContent || '').length;
    const width = Number(node.offsetWidth) || Math.max(52, textLength * 7 + 24);
    const height = Number(node.offsetHeight) || 28;
    const hasCursor = Number.isFinite(clientX) && Number.isFinite(clientY);

    let x = hasCursor ? clientX + 16 : (viewport.width - width) / 2;
    let y = hasCursor ? clientY - height - 12 : viewport.height - height - 22;

    if (viewport.width > 0) x = clamp(x, 10, Math.max(10, viewport.width - width - 10));
    if (viewport.height > 0) y = clamp(y, 10, Math.max(10, viewport.height - height - 10));

    try {
      node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    } catch {
      // A partial DOM shim may not expose a style object.
    }
  };

  const scheduleHide = () => {
    if (!element || (!visible && fadeTimer !== null)) return;
    if (!visible && fadeTimer === null) return;

    visible = false;
    try {
      element.style.transition = 'opacity 650ms ease, transform 80ms linear';
      element.style.opacity = '0';
      element.dataset.visible = 'false';
    } catch {
      // The node may have been removed by the host page.
    }

    clearFadeTimer();
    try {
      fadeTimer = globalThis.setTimeout(() => {
        fadeTimer = null;
        if (!visible && element) {
          try {
            element.style.visibility = 'hidden';
          } catch {
            // Ignore detached nodes.
          }
        }
      }, STRIP_FADE_MS);
    } catch {
      fadeTimer = null;
    }
  };

  const update = (cm, clientX, clientY) => {
    const value = Number(cm);
    if (!Number.isFinite(value) || value < 0) return bestCm;
    if (value > bestCm) bestCm = value;
    if (value < STRIP_THRESHOLD_CM) {
      scheduleHide();
      return bestCm;
    }

    const node = ensureElement();
    if (!node) return bestCm;

    clearFadeTimer();
    const label = `${value.toFixed(1)} cm`;
    if (node.textContent !== label) node.textContent = label;

    if (!visible) {
      visible = true;
      try {
        node.style.transition = 'opacity 160ms ease, transform 80ms linear';
        node.style.visibility = 'visible';
        node.dataset.visible = 'true';
      } catch {
        // The visual is best-effort in partial DOM implementations.
      }
    }

    try {
      node.style.opacity = '1';
    } catch {
      // Ignore detached nodes.
    }
    place(node, clientX, clientY);
    return bestCm;
  };

  return {
    update,
    hide: scheduleHide,
    getBestCm: () => bestCm,
  };
}
