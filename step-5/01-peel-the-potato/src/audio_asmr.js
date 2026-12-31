// Zero-dependency procedural WebAudio ASMR for Peel the Potato.
// The AudioContext is created only by unlock(), never at module import time.
// Every public method is guarded: unsupported, suspended, muted, or closed
// contexts stay silent instead of throwing into the interaction loop.

export function createAsmrAudio() {
  const MASTER_LEVEL = 0.72;
  const EPSILON = 0.0001;
  const MAX_VOICES = 44;
  const MAX_CRACKLES_PER_UPDATE = 4;

  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  let scrape = null;
  let rustle = null;
  let crackleBudget = 0;
  let lastCrackleTime = -1;

  const voices = new Set();
  const voiceTimers = new Set();

  function clamp01(value) {
    try {
      const n = Number(value);
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
    } catch {
      return 0;
    }
  }

  function audioContextClass() {
    try {
      if (typeof window !== 'undefined') {
        return window.AudioContext || window.webkitAudioContext || null;
      }
      if (typeof globalThis !== 'undefined') {
        return globalThis.AudioContext || globalThis.webkitAudioContext || null;
      }
    } catch {
      // Access to a host constructor can be blocked by a privacy shim.
    }
    return null;
  }

  function getNoiseBuffer(context) {
    if (noiseBuffer) return noiseBuffer;
    try {
      const sampleRate = context.sampleRate || 44100;
      const length = Math.max(1, Math.floor(sampleRate * 2));
      const buffer = context.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 0x6d2b79f5;
      let brown = 0;
      for (let i = 0; i < length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const white = (seed / 4294967296) * 2 - 1;
        brown = (brown + 0.018 * white) / 1.018;
        data[i] = Math.max(-1, Math.min(1, white * 0.56 + brown * 3.1));
      }
      noiseBuffer = buffer;
    } catch {
      noiseBuffer = null;
    }
    return noiseBuffer;
  }

  function getOrCreateContext() {
    try {
      if (ctx && ctx.state === 'closed') resetContext();
      if (ctx) return ctx;
      const Context = audioContextClass();
      if (!Context) return null;
      const context = new Context();
      const gain = context.createGain();
      gain.gain.value = muted ? EPSILON : MASTER_LEVEL;

      let output = gain;
      if (typeof context.createDynamicsCompressor === 'function') {
        try {
          const compressor = context.createDynamicsCompressor();
          compressor.threshold.value = -18;
          compressor.knee.value = 18;
          compressor.ratio.value = 3.5;
          compressor.attack.value = 0.003;
          compressor.release.value = 0.14;
          output.connect(compressor);
          output = compressor;
        } catch {
          // A minimal AudioContext mock may not expose every compressor param.
        }
      }
      output.connect(context.destination);
      ctx = context;
      master = gain;
      getNoiseBuffer(context);
      return context;
    } catch {
      resetContext();
      return null;
    }
  }

  function readyContext() {
    if (!ctx || !master) return null;
    if (ctx.state === 'closed') {
      resetContext();
      return null;
    }
    if (ctx.state !== 'running' || muted) {
      if (scrape) {
        const old = scrape;
        scrape = null;
        stopScrapeNode(old);
      }
      if (rustle) {
        const old = rustle;
        rustle = null;
        stopRustleNode(old);
      }
      resetCrackleClock();
      return null;
    }
    return ctx;
  }

  function unlock() {
    try {
      const context = getOrCreateContext();
      if (!context) return Promise.resolve(false);
      if (context.state === 'suspended' && typeof context.resume === 'function') {
        try {
          return Promise.resolve()
            .then(() => context.resume())
            .then(() => context.state === 'running')
            .catch(() => false);
        } catch {
          return Promise.resolve(false);
        }
      }
      return Promise.resolve(context.state === 'running');
    } catch {
      return Promise.resolve(false);
    }
  }

  function setMuted(value) {
    try {
      muted = Boolean(value);
      if (ctx && master) {
        const param = master.gain;
        if (typeof param.cancelAndHoldAtTime === 'function') {
          try { param.cancelAndHoldAtTime(ctx.currentTime); } catch { cancelParam(param, ctx.currentTime); }
        } else {
          cancelParam(param, ctx.currentTime);
        }
        targetParam(param, muted ? EPSILON : MASTER_LEVEL, 0.018);
      }
      if (muted) {
        stopPeelScrape();
        stopRotateRustle();
      }
    } catch {
      // Muting must never break the pointer/interaction path.
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function setParamValue(param, value, at) {
    if (!param) return;
    try { param.setValueAtTime(value, at); } catch { try { param.value = value; } catch { /* no-op */ } }
  }

  function linearParam(param, value, at) {
    if (!param) return;
    try { param.linearRampToValueAtTime(value, at); } catch { try { param.value = value; } catch { /* no-op */ } }
  }

  function exponentialParam(param, value, at) {
    if (!param) return;
    const safeValue = Math.max(EPSILON, value);
    try { param.exponentialRampToValueAtTime(safeValue, at); } catch { try { param.value = safeValue; } catch { /* no-op */ } }
  }

  function cancelParam(param, at) {
    if (!param) return;
    try {
      if (typeof param.cancelScheduledValues === 'function') param.cancelScheduledValues(at);
    } catch { /* no-op */ }
  }

  function holdParam(param, at) {
    if (!param) return;
    if (typeof param.cancelAndHoldAtTime === 'function') {
      try {
        param.cancelAndHoldAtTime(at);
        return;
      } catch {
        // Fall through for older Web Audio implementations.
      }
    }
    cancelParam(param, at);
    const current = Number.isFinite(param.value) ? param.value : EPSILON;
    setParamValue(param, Math.max(EPSILON, current), at);
  }

  function targetParam(param, value, timeConstant, at = ctx?.currentTime || 0) {
    if (!param) return;
    const safeValue = Math.max(EPSILON, value);
    try {
      if (typeof param.setTargetAtTime === 'function') param.setTargetAtTime(safeValue, at, timeConstant);
      else param.value = safeValue;
    } catch {
      try { param.value = safeValue; } catch { /* no-op */ }
    }
  }

  function makeNoiseSource(context, loop = false) {
    const source = context.createBufferSource();
    const buffer = getNoiseBuffer(context);
    if (buffer) source.buffer = buffer;
    source.loop = loop;
    return source;
  }

  function disconnectNode(node) {
    try { node?.disconnect?.(); } catch { /* already disconnected */ }
  }

  function releaseVoice(voice) {
    if (!voice) return;
    voices.delete(voice);
    if (voice.timer) {
      clearTimeout(voice.timer);
      voiceTimers.delete(voice.timer);
      voice.timer = 0;
    }
    try { voice.source.onended = null; } catch { /* no-op */ }
    disconnectNode(voice.source);
    for (const node of voice.nodes) disconnectNode(node);
  }

  function retireVoice(voice, fade = 0.008) {
    if (!voice || voice.retiring) return;
    voice.retiring = true;
    voices.delete(voice);
    if (!ctx) {
      safeStop(voice.source);
      releaseVoice(voice);
      return;
    }
    try {
      const now = ctx.currentTime;
      if (voice.gain) {
        holdParam(voice.gain.gain, now);
        linearParam(voice.gain.gain, 0, now + fade);
      }
      safeStop(voice.source, now + fade + 0.012);
    } catch {
      safeStop(voice.source);
    }
  }

  function trackVoice(source, nodes, endTime, gain = null) {
    const voice = { source, nodes, endTime, gain, retiring: false, timer: 0 };
    voices.add(voice);
    while (voices.size > MAX_VOICES) {
      let oldest = null;
      for (const candidate of voices) {
        if (!candidate.retiring && (!oldest || candidate.endTime < oldest.endTime)) oldest = candidate;
      }
      if (!oldest) oldest = voices.values().next().value;
      if (!oldest) break;
      retireVoice(oldest);
    }
    const ttl = Math.max(60, (endTime - ctx.currentTime + 0.12) * 1000);
    voice.timer = setTimeout(() => releaseVoice(voice), ttl);
    voiceTimers.add(voice.timer);
    try { source.onended = () => releaseVoice(voice); } catch { /* no-op */ }
    return voice;
  }

  function cleanup(source, nodes) {
    try {
      source.onended = () => {
        disconnectNode(source);
        for (const node of nodes) disconnectNode(node);
      };
    } catch {
      // Looped sources still stop cleanly if onended is unavailable.
    }
  }

  function safeStop(source, when) {
    try { source.stop?.(when); } catch { /* already stopped or unsupported */ }
  }

  function connectOutput(context, node, pan) {
    if (Number.isFinite(pan) && typeof context.createStereoPanner === 'function') {
      let panner = null;
      try {
        panner = context.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        node.connect(panner);
        panner.connect(master);
        return [panner];
      } catch {
        disconnectNode(panner);
      }
    }
    node.connect(master);
    return [];
  }

  function noiseBurst(context, options = {}) {
    let voice = null;
    let source = null;
    let filter = null;
    let gain = null;
    try {
      // Admission control keeps the real concurrent voice count bounded even
      // when several interactions fire in the same animation frame.
      if (voices.size >= MAX_VOICES) return false;
      const buffer = getNoiseBuffer(context);
      if (!buffer) return false;
      const delay = Number.isFinite(options.delay) ? options.delay : 0;
      const start = context.currentTime + Math.max(0, delay);
      const duration = Math.max(0.012, options.duration || 0.1);
      const attack = Math.max(0.0003, Math.min(options.attack || 0.004, duration * 0.45));
      const peak = Math.max(EPSILON * 2, options.peak || 0.03);
      source = makeNoiseSource(context, false);
      filter = context.createBiquadFilter();
      gain = context.createGain();
      filter.type = options.type || 'bandpass';
      filter.Q.value = options.q || 1;
      const frequency = Math.max(20, options.frequency || 2000);
      setParamValue(filter.frequency, frequency, start);
      if (options.midFrequency) {
        exponentialParam(filter.frequency, options.midFrequency, start + duration * 0.45);
      }
      if (options.endFrequency) {
        exponentialParam(filter.frequency, options.endFrequency, start + duration);
      }
      setParamValue(gain.gain, EPSILON, start);
      linearParam(gain.gain, peak, start + attack);
      exponentialParam(gain.gain, EPSILON, start + duration);
      source.connect(filter);
      filter.connect(gain);
      const outputNodes = connectOutput(context, gain, options.pan);
      const nodes = [filter, gain, ...outputNodes];
      voice = trackVoice(source, nodes, start + duration + 0.05, gain);
      const maxOffset = Math.max(0, buffer.duration - duration - 0.03);
      const offset = Math.random() * Math.min(1.5, maxOffset);
      source.start(start, offset, duration + 0.02);
      safeStop(source, start + duration + 0.035);
      return true;
    } catch {
      if (voice) releaseVoice(voice);
      else {
        safeStop(source);
        disconnectNode(source);
        disconnectNode(filter);
        disconnectNode(gain);
      }
      return false;
    }
  }

  function tone(context, options = {}) {
    let voice = null;
    let oscillator = null;
    let gain = null;
    try {
      if (voices.size >= MAX_VOICES) return false;
      const delay = Number.isFinite(options.delay) ? options.delay : 0;
      const start = context.currentTime + Math.max(0, delay);
      const duration = Math.max(0.02, options.duration || 0.2);
      const attack = Math.max(0.0005, Math.min(options.attack || 0.003, duration * 0.3));
      const peak = Math.max(EPSILON * 2, options.peak || 0.03);
      oscillator = context.createOscillator();
      gain = context.createGain();
      oscillator.type = options.type || 'sine';
      const frequency = Math.max(20, options.frequency || 440);
      setParamValue(oscillator.frequency, frequency, start);
      if (options.endFrequency) {
        exponentialParam(oscillator.frequency, options.endFrequency, start + duration);
      }
      setParamValue(gain.gain, EPSILON, start);
      linearParam(gain.gain, peak, start + attack);
      exponentialParam(gain.gain, EPSILON, start + duration);
      oscillator.connect(gain);
      const outputNodes = connectOutput(context, gain, options.pan);
      const nodes = [gain, ...outputNodes];
      voice = trackVoice(oscillator, nodes, start + duration + 0.04, gain);
      oscillator.start(start);
      safeStop(oscillator, start + duration + 0.025);
      return true;
    } catch {
      if (voice) releaseVoice(voice);
      else {
        safeStop(oscillator);
        disconnectNode(oscillator);
        disconnectNode(gain);
      }
      return false;
    }
  }

  function fiberSnap(context, speed, tension, delay = 0) {
    const frequency = 2800 * Math.pow(6500 / 2800, Math.random());
    const endFrequency = Math.max(2800, Math.min(6500, frequency * (0.88 + Math.random() * 0.18)));
    const duration = 0.0035 + Math.random() * 0.0075;
    const peak = (0.009 + Math.pow(speed, 0.7) * 0.017) * (0.78 + Math.random() * 0.44) * (0.86 + tension * 0.28);
    return noiseBurst(context, {
      delay,
      duration,
      attack: 0.0003,
      peak,
      type: 'bandpass',
      frequency,
      endFrequency,
      q: 3.2 + Math.random() * 4.8,
      pan: (Math.random() - 0.5) * 0.7,
    });
  }

  function resetCrackleClock() {
    crackleBudget = 0;
    lastCrackleTime = -1;
  }

  function startScrape() {
    let source = null;
    const nodes = [];
    try {
      const context = readyContext();
      if (!context || !getNoiseBuffer(context)) return null;
      source = makeNoiseSource(context, true);
      const highpass = context.createBiquadFilter();
      const warm = context.createBiquadFilter();
      const dry = context.createBiquadFilter();
      const air = context.createBiquadFilter();
      const warmMix = context.createGain();
      const dryMix = context.createGain();
      const airMix = context.createGain();
      const gain = context.createGain();
      nodes.push(highpass, warm, dry, air, warmMix, dryMix, airMix, gain);

      highpass.type = 'highpass';
      highpass.frequency.value = 180;
      highpass.Q.value = 0.5;

      // Warm, moist separation body: 500-1200 Hz.
      warm.type = 'bandpass';
      warm.frequency.value = 620;
      warm.Q.value = 0.82;

      // Continuous dry paper fiber bed, opened up by faster pulling.
      dry.type = 'bandpass';
      dry.frequency.value = 1900;
      dry.Q.value = 1;

      // A whisper of air makes a fast pull read as a silky rip.
      air.type = 'highpass';
      air.frequency.value = 3200;
      air.Q.value = 0.55;

      warmMix.gain.value = 0.2;
      dryMix.gain.value = 0.35;
      airMix.gain.value = 0;
      gain.gain.value = 0;

      source.connect(highpass);
      highpass.connect(warm);
      highpass.connect(dry);
      highpass.connect(air);
      warm.connect(warmMix);
      dry.connect(dryMix);
      air.connect(airMix);
      warmMix.connect(gain);
      dryMix.connect(gain);
      airMix.connect(gain);
      gain.connect(master);
      source.start();
      cleanup(source, nodes);
      return { source, warm, dry, air, warmMix, dryMix, airMix, gain, nodes };
    } catch {
      safeStop(source);
      disconnectNode(source);
      for (const node of nodes) disconnectNode(node);
      return null;
    }
  }

  function stopScrapeNode(node) {
    if (!node) return;
    try {
      if (ctx) {
        const now = ctx.currentTime;
        holdParam(node.gain.gain, now);
        linearParam(node.gain.gain, 0, now + 0.06);
      } else {
        node.gain.gain.value = 0;
      }
    } catch {
      try { node.gain.gain.value = 0; } catch { /* no-op */ }
    }
    safeStop(node.source, (ctx?.currentTime || 0) + 0.13);
  }

  function updatePeelScrape(speed, tension) {
    try {
      const s = clamp01(speed);
      const t = clamp01(tension);
      const context = readyContext();
      if (!context) return;
      if (s < 0.008) {
        if (scrape) {
          const old = scrape;
          scrape = null;
          stopScrapeNode(old);
        }
        resetCrackleClock();
        return;
      }
      if (!scrape) {
        scrape = startScrape();
        if (!scrape) return;
      }

      const level = Math.pow(s, 1.18) * (0.03 + t * 0.048);
      targetParam(scrape.gain.gain, level, 0.028);
      targetParam(scrape.warm.frequency, 520 + s * 580, 0.055);
      targetParam(scrape.warm.Q, 0.68 + t * 0.34, 0.065);
      targetParam(scrape.dry.frequency, 1450 + s * 2150, 0.04);
      targetParam(scrape.dry.Q, 0.72 + s * 1.15, 0.05);
      targetParam(scrape.air.frequency, 2800 + s * 900, 0.06);
      targetParam(scrape.dryMix.gain, 0.24 + t * 0.52 + s * 0.12, 0.055);
      targetParam(scrape.warmMix.gain, 0.12 + (1 - t) * 0.4, 0.07);
      targetParam(scrape.airMix.gain, s * s * 0.14, 0.075);

      // Stochastic renewal scheduling: crackle density stays proportional to
      // drag speed without turning a slow drag into a machine-gun burst.
      const now = context.currentTime;
      if (lastCrackleTime < 0) {
        lastCrackleTime = now;
        return;
      }
      const dt = Math.max(0, Math.min(0.09, now - lastCrackleTime));
      lastCrackleTime = now;
      const rate = (3 + s * 62) * (0.8 + t * 0.4);
      crackleBudget = Math.min(MAX_CRACKLES_PER_UPDATE, crackleBudget + dt * rate);
      const count = Math.min(MAX_CRACKLES_PER_UPDATE, Math.floor(crackleBudget));
      crackleBudget -= count;
      const spread = Math.min(0.045, dt + 0.008);
      for (let i = 0; i < count; i++) {
        const delay = ((i + Math.random()) / Math.max(1, count)) * spread;
        fiberSnap(context, s, t, delay);
      }
    } catch {
      // A transient audio-node failure must not interrupt peeling.
    }
  }

  function stopPeelScrape() {
    const old = scrape;
    scrape = null;
    if (old) stopScrapeNode(old);
    resetCrackleClock();
  }

  function startRustle() {
    let source = null;
    const nodes = [];
    try {
      const context = readyContext();
      if (!context || !getNoiseBuffer(context)) return null;
      source = makeNoiseSource(context, true);
      const highpass = context.createBiquadFilter();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      nodes.push(highpass, filter, gain);
      highpass.type = 'highpass';
      highpass.frequency.value = 160;
      highpass.Q.value = 0.5;
      filter.type = 'lowpass';
      filter.frequency.value = 850;
      filter.Q.value = 0.32;
      gain.gain.value = 0;
      source.connect(highpass);
      highpass.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start();
      cleanup(source, nodes);
      return { source, filter, gain, nodes };
    } catch {
      safeStop(source);
      disconnectNode(source);
      for (const node of nodes) disconnectNode(node);
      return null;
    }
  }

  function stopRustleNode(node) {
    if (!node) return;
    try {
      if (ctx) {
        const now = ctx.currentTime;
        holdParam(node.gain.gain, now);
        linearParam(node.gain.gain, 0, now + 0.08);
      } else {
        node.gain.gain.value = 0;
      }
    } catch {
      try { node.gain.gain.value = 0; } catch { /* no-op */ }
    }
    safeStop(node.source, (ctx?.currentTime || 0) + 0.2);
  }

  function stopRotateRustle() {
    const old = rustle;
    rustle = null;
    if (old) stopRustleNode(old);
  }

  function playRotateRustle(speed) {
    try {
      const s = clamp01(speed);
      const context = readyContext();
      if (!context) return;
      if (!rustle) {
        if (s < 0.01) return;
        rustle = startRustle();
        if (!rustle) return;
      }
      if (s < 0.008) {
        stopRotateRustle();
        return;
      }
      targetParam(rustle.gain.gain, Math.pow(s, 1.35) * 0.011, 0.075);
      targetParam(rustle.filter.frequency, 480 + s * 1250, 0.09);
    } catch {
      // Silent fallback.
    }
  }

  function playGrabSkin() {
    const context = readyContext();
    if (!context) return;
    noiseBurst(context, { duration: 0.085, attack: 0.006, peak: 0.022, type: 'lowpass', frequency: 780, endFrequency: 430, q: 0.65 });
    const impulses = [0, 0.009, 0.021, 0.035, 0.049, 0.061];
    for (let i = 0; i < impulses.length; i++) {
      fiberSnap(context, 0.38, 0.55, impulses[i]);
    }
  }

  function playPeelFlick(strength = 0.6) {
    const context = readyContext();
    if (!context) return;
    const power = 0.25 + clamp01(strength) * 0.75;

    // Airy lift, deliberately quieter than the paper landing.
    noiseBurst(context, {
      duration: 0.135,
      attack: 0.04,
      peak: 0.019 * power,
      type: 'highpass',
      frequency: 900,
      endFrequency: 4200,
      q: 0.5,
      pan: -0.16,
    });

    // First damped paper landing at about 150 ms.
    noiseBurst(context, {
      delay: 0.145,
      duration: 0.068,
      attack: 0.0018,
      peak: 0.029 * power,
      type: 'bandpass',
      frequency: 1750,
      endFrequency: 620,
      q: 0.85,
      pan: 0.12,
    });
    tone(context, { delay: 0.145, duration: 0.062, frequency: 175, endFrequency: 95, peak: 0.014 * power, attack: 0.0015 });
    for (let i = 0; i < 3; i++) {
      fiberSnap(context, 0.5, 0.45, 0.151 + i * 0.009 + Math.random() * 0.004);
    }

    // Curled flake flutter, then the tiny second tap at about 230 ms.
    noiseBurst(context, { delay: 0.184, duration: 0.038, attack: 0.002, peak: 0.008 * power, type: 'highpass', frequency: 2900, endFrequency: 3900, q: 0.6, pan: -0.2 });
    noiseBurst(context, {
      delay: 0.228,
      duration: 0.052,
      attack: 0.0012,
      peak: 0.019 * power,
      type: 'bandpass',
      frequency: 1250,
      endFrequency: 430,
      q: 1.1,
      pan: 0.08,
    });
    tone(context, { delay: 0.228, duration: 0.048, frequency: 145, endFrequency: 78, peak: 0.009 * power, attack: 0.0012 });
  }

  function playCompleteChime() {
    const context = readyContext();
    if (!context) return;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0];
    const delays = [0, 0.085, 0.17, 0.27, 0.39];
    for (let i = 0; i < notes.length; i++) {
      tone(context, { delay: delays[i], duration: 0.58, frequency: notes[i], peak: 0.052, attack: 0.004, type: 'sine', pan: (i - 2) * 0.08 });
      tone(context, { delay: delays[i], duration: 0.15, frequency: notes[i] * 3.98, peak: 0.011, attack: 0.0015, type: 'sine', pan: (2 - i) * 0.06 });
    }
    noiseBurst(context, { duration: 1.35, attack: 0.18, peak: 0.013, type: 'highpass', frequency: 3900, endFrequency: 5100, q: 0.45 });
  }

  function sprinkleGrains(context, kind) {
    const count = 6 + Math.floor(Math.random() * 5); // 6-10 grains.
    let previousDelay = 0;
    for (let i = 0; i < count; i++) {
      const progress = i / (count - 1);
      const jitter = (Math.random() - 0.5) * 0.018;
      const delay = i === count - 1
        ? 0.26
        : Math.max(previousDelay, Math.min(0.242, progress * 0.26 + jitter));
      previousDelay = delay;
      let frequency;
      let q;
      let duration;
      let peak;
      if (kind === 'bacon') {
        frequency = 1400 + Math.random() * 3000;
        q = 1.3 + Math.random() * 2.2;
        duration = 0.012 + Math.random() * 0.014;
        peak = 0.018 + Math.random() * 0.018;
      } else if (kind === 'salt') {
        frequency = 3600 + Math.random() * 2900;
        q = 3 + Math.random() * 4;
        duration = 0.006 + Math.random() * 0.008;
        peak = 0.009 + Math.random() * 0.012;
      } else {
        frequency = 1100 + Math.random() * 2400;
        q = 1 + Math.random() * 2;
        duration = 0.01 + Math.random() * 0.016;
        peak = 0.014 + Math.random() * 0.014;
      }
      noiseBurst(context, {
        delay,
        duration,
        attack: 0.0004,
        peak,
        type: 'bandpass',
        frequency,
        endFrequency: Math.max(20, frequency * (0.82 + Math.random() * 0.22)),
        q,
        pan: (Math.random() - 0.5) * 0.8,
      });
    }
  }

  function playToppingDrop(toppingIdx) {
    const context = readyContext();
    if (!context) return;
    try {
      const index = Number(toppingIdx);
      if (!Number.isInteger(index) || index < 0 || index > 7) return;
      switch (index) {
        case 0: // Butter: warm melting sizzle over steaming flesh.
          noiseBurst(context, { duration: 0.62, attack: 0.045, peak: 0.026, type: 'bandpass', frequency: 780, endFrequency: 1580, q: 0.62, pan: -0.08 });
          noiseBurst(context, { delay: 0.018, duration: 0.5, attack: 0.035, peak: 0.014, type: 'highpass', frequency: 2300, endFrequency: 4300, q: 0.5, pan: 0.14 });
          for (let i = 0; i < 5; i++) {
            noiseBurst(context, { delay: 0.03 + i * 0.047 + Math.random() * 0.018, duration: 0.014, attack: 0.0006, peak: 0.005 + Math.random() * 0.004, type: 'bandpass', frequency: 2800 + Math.random() * 2600, q: 2.5, pan: (Math.random() - 0.5) * 0.5 });
          }
          tone(context, { duration: 0.15, frequency: 185, endFrequency: 118, peak: 0.014, attack: 0.005, type: 'sine' });
          break;
        case 1: // Cheese: velvety warm plop with a soft stretch tail.
          tone(context, { duration: 0.19, frequency: 265, endFrequency: 92, peak: 0.043, attack: 0.004, type: 'triangle' });
          tone(context, { delay: 0.018, duration: 0.24, frequency: 430, endFrequency: 285, peak: 0.007, attack: 0.012, type: 'sine', pan: 0.1 });
          noiseBurst(context, { duration: 0.12, attack: 0.006, peak: 0.02, type: 'lowpass', frequency: 1250, endFrequency: 580, q: 0.75 });
          break;
        case 2: // Bacon: crunchy staggered multi-grain cascade.
          sprinkleGrains(context, 'bacon');
          noiseBurst(context, { delay: 0.245, duration: 0.055, attack: 0.002, peak: 0.012, type: 'lowpass', frequency: 950, endFrequency: 480, q: 0.7 });
          break;
        case 3: // Sour cream: creamy soft scoop thump.
          noiseBurst(context, { duration: 0.16, attack: 0.018, peak: 0.028, type: 'lowpass', frequency: 680, endFrequency: 1280, q: 0.65 });
          tone(context, { duration: 0.14, frequency: 168, endFrequency: 82, peak: 0.026, attack: 0.004, type: 'sine' });
          noiseBurst(context, { delay: 0.052, duration: 0.08, attack: 0.01, peak: 0.008, type: 'bandpass', frequency: 520, endFrequency: 760, q: 0.8 });
          break;
        case 4: // Salt and pepper: bright crystal sprinkle.
          sprinkleGrains(context, 'salt');
          for (let i = 0; i < 3; i++) {
            tone(context, { delay: 0.04 + i * 0.064, duration: 0.028, frequency: 1100 + i * 170, peak: 0.0045, attack: 0.0008, type: 'sine', pan: (i - 1) * 0.22 });
          }
          break;
        case 5: // Chili: warm dusty crisp sprinkle.
          noiseBurst(context, { duration: 0.27, attack: 0.012, peak: 0.016, type: 'bandpass', frequency: 1350, endFrequency: 2450, q: 0.7 });
          sprinkleGrains(context, 'chili');
          break;
        case 6: // Ketchup: gentle squeeze-bottle squirt and bubbles.
          noiseBurst(context, { duration: 0.26, attack: 0.018, peak: 0.032, type: 'bandpass', frequency: 580, midFrequency: 1500, endFrequency: 760, q: 2.4, pan: -0.1 });
          for (let i = 0; i < 3; i++) {
            tone(context, { delay: 0.025 + i * 0.052, duration: 0.06, frequency: 390 + i * 70, endFrequency: 610 + i * 85, peak: 0.011, attack: 0.003, type: 'sine', pan: 0.12 });
          }
          break;
        case 7: // Caviar: tiny sparkling crystal harp.
          const notes = [1567.98, 2093.0, 2637.02, 3135.96];
          const delays = [0, 0.028, 0.058, 0.09];
          for (let i = 0; i < notes.length; i++) {
            tone(context, { delay: delays[i], duration: 0.34 - i * 0.035, frequency: notes[i], peak: 0.016 - i * 0.002, attack: 0.0012, type: 'sine', pan: (i - 1.5) * 0.16 });
            tone(context, { delay: delays[i], duration: 0.12, frequency: notes[i] * 2.01, peak: 0.0035, attack: 0.0008, type: 'sine', pan: (1.5 - i) * 0.12 });
          }
          noiseBurst(context, { duration: 0.2, attack: 0.003, peak: 0.006, type: 'highpass', frequency: 6200, q: 0.5 });
          break;
        default:
          break;
      }
    } catch {
      // A single unsupported node must not break the topping interaction.
    }
  }

  function playNewPotato() {
    const context = readyContext();
    if (!context) return;
    tone(context, { duration: 0.23, frequency: 128, endFrequency: 52, peak: 0.068, attack: 0.004, type: 'sine' });
    noiseBurst(context, { delay: 0.12, duration: 0.18, attack: 0.008, peak: 0.032, type: 'lowpass', frequency: 980, endFrequency: 480, q: 0.55, pan: -0.08 });
    noiseBurst(context, { delay: 0.145, duration: 0.075, attack: 0.003, peak: 0.01, type: 'bandpass', frequency: 2100, endFrequency: 850, q: 1.2, pan: 0.14 });
  }

  function resetContext() {
    for (const timer of voiceTimers) clearTimeout(timer);
    voiceTimers.clear();
    for (const voice of [...voices]) {
      safeStop(voice.source);
      releaseVoice(voice);
    }
    if (scrape) safeStop(scrape.source);
    if (rustle) safeStop(rustle.source);
    scrape = null;
    rustle = null;
    resetCrackleClock();
    ctx = null;
    master = null;
    noiseBuffer = null;
  }

  return {
    unlock,
    setMuted,
    isMuted,
    playGrabSkin,
    updatePeelScrape,
    stopPeelScrape,
    playPeelFlick,
    playRotateRustle,
    playCompleteChime,
    playToppingDrop,
    playNewPotato,
  };
}
