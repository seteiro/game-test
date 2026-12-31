#!/usr/bin/env node
/**
 * Headless end-to-end QA for Peel the Potato.
 *
 *   node tools/run_browser_qa.mjs --dir site --out qa_screenshots
 *
 * The harness is intentionally dependency-light: it uses Node's built-in HTTP
 * server and discovers an installed Playwright package (project-local, global,
 * or npm's npx cache). Chromium is always run with software WebGL flags.
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const require = createRequire(import.meta.url);

const CHECK_NAMES = [
  'desktop_initial',
  'desktop_mouse_peel',
  'desktop_toppings',
  'brag_and_shelf',
  'language_switch',
  'mobile_portrait',
];

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.htm', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.ico', 'image/x-icon'],
  ['.json', 'application/json; charset=utf-8'],
  ['.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
  ['.ttf', 'font/ttf'],
  ['.mp3', 'audio/mpeg'],
  ['.wav', 'audio/wav'],
]);

const WEBGL_ARGS = [
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
  '--disable-dev-shm-usage',
];

class FatalBrowserError extends Error {
  constructor(kind, detail) {
    super(`${kind}: ${detail?.message || detail?.text || JSON.stringify(detail)}`);
    this.name = 'FatalBrowserError';
    this.kind = kind;
    this.detail = detail;
  }
}

function usage() {
  return [
    'Usage: node tools/run_browser_qa.mjs [--dir <site-dir>] [--out <screenshot-dir>]',
    '',
    'Defaults: --dir site (falls back to the current directory if site is absent)',
    '          --out qa_screenshots',
    '',
    'Exits 0 only when every interactive check passes and no browser/HTTP errors occur.',
  ].join('\n');
}

function parseArgs(argv) {
  const options = {
    dir: 'site',
    out: 'qa_screenshots',
    dirExplicit: false,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }
    if (arg === '--dir' || arg === '--out') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`${arg} requires a path`);
      }
      options[arg.slice(2)] = value;
      if (arg === '--dir') options.dirExplicit = true;
      index += 1;
      continue;
    }
    if (arg.startsWith('--dir=')) {
      options.dir = arg.slice('--dir='.length);
      options.dirExplicit = true;
      continue;
    }
    if (arg.startsWith('--out=')) {
      options.out = arg.slice('--out='.length);
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!options.dir) throw new Error('--dir cannot be empty');
  if (!options.out) throw new Error('--out cannot be empty');
  return options;
}

function errorInfo(error) {
  return {
    name: error?.name || 'Error',
    message: error?.message || String(error),
    ...(error?.stack ? { stack: String(error.stack) } : {}),
  };
}

async function pathExists(filePath) {
  try {
    await fsp.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function isDirectory(dirPath) {
  try {
    return (await fsp.stat(dirPath)).isDirectory();
  } catch {
    return false;
  }
}

async function resolveSiteRoot(requestedDir) {
  const primary = path.resolve(process.cwd(), requestedDir);
  if (await isDirectory(primary)) {
    if (!(await pathExists(path.join(primary, 'index.html')))) {
      throw new Error(`No index.html found in site directory: ${primary}`);
    }
    return { root: primary, fallback: false };
  }

  const fallback = process.cwd();
  if (path.resolve(fallback) !== path.resolve(primary)
    && await isDirectory(fallback)
    && await pathExists(path.join(fallback, 'index.html'))) {
    return { root: fallback, fallback: true };
  }

  throw new Error(`Site directory does not exist: ${primary} (and fallback ${fallback} has no index.html)`);
}

function sendText(res, status, message, extraHeaders = {}) {
  if (res.writableEnded) return;
  if (res.headersSent) {
    res.end(message);
    return;
  }
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(message);
}

async function startStaticServer(root, onHttpError) {
  const server = http.createServer(async (req, res) => {
    const report = (status, message) => {
      const item = {
        status,
        method: req.method || 'GET',
        url: `http://${req.headers.host || '127.0.0.1'}${req.url || '/'}`,
        source: 'server',
      };
      try {
        onHttpError?.(item);
      } catch {
        // Error reporting must never prevent the HTTP response itself.
      }
      sendText(res, status, message);
    };

    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        report(405, 'Method not allowed\n');
        return;
      }

      const requestUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let pathname;
      try {
        pathname = decodeURIComponent(requestUrl.pathname);
      } catch {
        report(400, 'Bad request\n');
        return;
      }
      if (pathname.includes('\0')) {
        report(400, 'Bad request\n');
        return;
      }

      const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      let filePath = path.resolve(root, relativePath);
      if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
        report(403, 'Forbidden\n');
        return;
      }

      let stat;
      try {
        stat = await fsp.stat(filePath);
      } catch {
        report(404, 'Not found\n');
        return;
      }

      if (stat.isDirectory()) {
        filePath = path.join(filePath, 'index.html');
        try {
          stat = await fsp.stat(filePath);
        } catch {
          report(404, 'Not found\n');
          return;
        }
      }
      if (!stat.isFile()) {
        report(404, 'Not found\n');
        return;
      }

      const contentType = MIME_TYPES.get(path.extname(filePath).toLowerCase())
        || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stat.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(filePath);
      stream.on('error', () => {
        report(500, 'Read error\n');
        res.destroy();
      });
      stream.pipe(res);
    } catch (error) {
      report(500, `Internal server error: ${error?.message || error}\n`);
    }
  });

  await new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    server.once('error', onError);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', onError);
      resolve();
    });
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    await new Promise((resolve) => server.close(resolve));
    throw new Error('Static server did not expose a TCP port');
  }

  return {
    server,
    url: `http://127.0.0.1:${address.port}/`,
    root,
  };
}

async function closeServer(server) {
  if (!server) return;
  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
    server.closeAllConnections?.();
  });
}

function createMonitor(summary) {
  let fatalError = null;
  let rejectFatal;
  let shuttingDown = false;
  const attachedPages = new WeakSet();
  const seenHttpErrors = new Set();
  const fatalPromise = new Promise((_, reject) => {
    rejectFatal = reject;
  });
  // A fatal can occur before the first guarded operation. Mark it handled while
  // keeping the rejection available to every Promise.race below.
  fatalPromise.catch(() => {});

  const raiseFatal = (kind, detail) => {
    if (fatalError) return;
    fatalError = new FatalBrowserError(kind, detail);
    rejectFatal(fatalError);
  };

  const guard = async (operation) => {
    const pending = Promise.resolve(operation);
    if (fatalError) {
      pending.catch(() => {});
      throw fatalError;
    }
    return Promise.race([pending, fatalPromise]);
  };

  const assertHealthy = () => {
    if (fatalError) throw fatalError;
  };

  const recordConsoleError = (page, message) => {
    if (shuttingDown) return;
    const item = {
      text: message.text(),
      location: message.location(),
      pageUrl: page.url(),
    };
    summary.consoleErrors.push(item);
    raiseFatal('console.error', item);
  };

  const recordPageError = (page, error) => {
    if (shuttingDown) return;
    const item = {
      message: error?.message || String(error),
      stack: error?.stack || null,
      pageUrl: page.url(),
    };
    summary.pageErrors.push(item);
    raiseFatal('pageerror', item);
  };

  const recordHttpError = (item) => {
    if (shuttingDown) return;
    const normalized = {
      status: Number(item.status),
      method: item.method || 'GET',
      url: item.url,
      resourceType: item.resourceType || null,
      source: item.source || 'page',
    };
    const key = `${normalized.method} ${normalized.url} ${normalized.status}`;
    if (seenHttpErrors.has(key)) return;
    seenHttpErrors.add(key);
    summary.httpErrors.push(normalized);
    if (normalized.status === 404) {
      summary.http404s.push(normalized);
      raiseFatal('http404', normalized);
    }
  };

  const recordRequestFailure = (page, request) => {
    if (shuttingDown) return;
    summary.requestFailures.push({
      url: request.url(),
      method: request.method(),
      resourceType: request.resourceType(),
      error: request.failure()?.errorText || 'Request failed',
      pageUrl: page.url(),
    });
  };

  const attach = (page) => {
    if (!page || attachedPages.has(page)) return;
    attachedPages.add(page);
    page.on('console', (message) => {
      if (message.type() === 'error') recordConsoleError(page, message);
    });
    page.on('pageerror', (error) => recordPageError(page, error));
    page.on('response', (response) => {
      if (response.status() >= 400) {
        recordHttpError({
          status: response.status(),
          method: response.request().method(),
          url: response.url(),
          resourceType: response.request().resourceType(),
          source: 'page',
        });
      }
    });
    page.on('requestfailed', (request) => recordRequestFailure(page, request));
    page.on('crash', () => {
      if (shuttingDown) return;
      const item = { message: 'Chromium page crashed', pageUrl: page.url() };
      summary.pageErrors.push(item);
      raiseFatal('page.crash', item);
    });
  };

  return {
    attach,
    assertHealthy,
    guard,
    recordHttpError,
    raiseFatal,
    setShuttingDown() {
      shuttingDown = true;
    },
  };
}

function compareCandidates(left, right) {
  const leftStable = !left.version.includes('-');
  const rightStable = !right.version.includes('-');
  if (leftStable !== rightStable) return leftStable ? -1 : 1;
  return right.version.localeCompare(left.version, undefined, { numeric: true });
}

async function discoverPlaywrightCandidates() {
  const candidates = [];
  const seen = new Set();

  const addCandidate = async (resolved, name) => {
    if (!resolved || seen.has(resolved)) return;
    seen.add(resolved);
    let loaded;
    try {
      loaded = require(resolved);
    } catch (error) {
      if (error?.code !== 'ERR_REQUIRE_ESM') throw error;
      loaded = await import(pathToFileURL(resolved).href);
    }
    if (!loaded?.chromium) return;
    let version = 'unknown';
    try {
      const packageJson = JSON.parse(await fsp.readFile(path.join(path.dirname(resolved), 'package.json'), 'utf8'));
      version = String(packageJson.version || version);
    } catch {
      // Version is only used to prefer stable installs; loading can continue.
    }
    candidates.push({ name, version, modulePath: resolved, playwright: loaded });
  };

  const searchRoots = [SCRIPT_DIR, PROJECT_ROOT, process.cwd()];
  for (const root of searchRoots) {
    const localRequire = createRequire(pathToFileURL(path.join(root, '__browser_qa_loader__.js')));
    for (const name of ['playwright', 'playwright-core']) {
      try {
        await addCandidate(localRequire.resolve(name), name);
      } catch (error) {
        if (error?.code !== 'MODULE_NOT_FOUND') throw error;
      }
    }
  }

  const envModulePath = process.env.PLAYWRIGHT_MODULE_PATH;
  if (envModulePath) {
    const absoluteModulePath = path.resolve(envModulePath);
    for (const name of ['playwright', 'playwright-core']) {
      try {
        await addCandidate(require.resolve(absoluteModulePath), path.basename(absoluteModulePath) || name);
        break;
      } catch (error) {
        if (error?.code !== 'MODULE_NOT_FOUND') throw error;
      }
    }
  }

  const npmCache = process.env.npm_config_cache
    ? path.join(process.env.npm_config_cache, '_npx')
    : path.join(os.homedir(), '.npm', '_npx');
  let cacheEntries = [];
  try {
    cacheEntries = await fsp.readdir(npmCache, { withFileTypes: true });
  } catch {
    cacheEntries = [];
  }
  for (const entry of cacheEntries) {
    if (!entry.isDirectory()) continue;
    for (const name of ['playwright', 'playwright-core']) {
      const packageDir = path.join(npmCache, entry.name, 'node_modules', name);
      if (!(await pathExists(path.join(packageDir, 'package.json')))) continue;
      try {
        await addCandidate(require.resolve(packageDir), name);
      } catch (error) {
        if (error?.code !== 'MODULE_NOT_FOUND') throw error;
      }
    }
  }

  return candidates.sort(compareCandidates);
}

function findSystemChromium() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    process.env.CHROME_PATH,
    process.env.GOOGLE_CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

async function launchChromium() {
  const candidates = await discoverPlaywrightCandidates();
  if (!candidates.length) {
    throw new Error(
      'Playwright is not installed. Install playwright or playwright-core locally, '
      + 'or set PLAYWRIGHT_MODULE_PATH to an existing package.',
    );
  }

  const launchErrors = [];
  for (const candidate of candidates) {
    let executablePath = null;
    try {
      executablePath = candidate.playwright.chromium.executablePath();
    } catch (error) {
      launchErrors.push(`${candidate.name}@${candidate.version}: ${error.message}`);
      continue;
    }
    if (!executablePath || !(await pathExists(executablePath))) {
      launchErrors.push(`${candidate.name}@${candidate.version}: bundled Chromium missing at ${executablePath || '(unknown)'}`);
      continue;
    }
    try {
      const browser = await candidate.playwright.chromium.launch({
        headless: true,
        args: WEBGL_ARGS,
      });
      return {
        browser,
        source: candidate.modulePath,
        package: candidate.name,
        version: candidate.version,
        executablePath,
      };
    } catch (error) {
      launchErrors.push(`${candidate.name}@${candidate.version}: ${error.message}`);
    }
  }

  const systemChromium = findSystemChromium();
  if (systemChromium) {
    for (const candidate of candidates.slice(0, 3)) {
      try {
        const browser = await candidate.playwright.chromium.launch({
          headless: true,
          executablePath: systemChromium,
          args: WEBGL_ARGS,
        });
        return {
          browser,
          source: candidate.modulePath,
          package: candidate.name,
          version: candidate.version,
          executablePath: systemChromium,
        };
      } catch (error) {
        launchErrors.push(`system Chromium via ${candidate.name}@${candidate.version}: ${error.message}`);
      }
    }
  }

  throw new Error(`Unable to launch Chromium with software WebGL. ${launchErrors.join(' | ')}`);
}

async function createMonitoredContext(browser, options, monitor, contexts) {
  const context = await monitor.guard(browser.newContext(options));
  contexts.push(context);
  context.setDefaultTimeout(10_000);
  context.setDefaultNavigationTimeout(25_000);
  context.on('page', (page) => monitor.attach(page));
  await monitor.guard(context.addInitScript(() => {
    try {
      globalThis.localStorage?.clear();
    } catch {
      // Storage can be unavailable in hardened/private browser contexts.
    }
  }));
  return context;
}

async function waitForRenderedCanvas(page, monitor, timeout = 20_000) {
  await monitor.guard(page.locator('#c').waitFor({ state: 'visible', timeout }));
  const handle = await monitor.guard(page.waitForFunction(() => {
    const canvas = document.querySelector('#c');
    if (!canvas || canvas.width < 2 || canvas.height < 2) return false;
    const gl = canvas.getContext('webgl2');
    if (!gl || gl.isContextLost()) return false;

    let pixels;
    try {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } catch {
      return false;
    }
    if (gl.getError() !== gl.NO_ERROR) return false;

    const strideX = Math.max(1, Math.floor(canvas.width / 140));
    const strideY = Math.max(1, Math.floor(canvas.height / 100));
    const colors = new Set();
    let minLuma = 255;
    let maxLuma = 0;
    let sum = 0;
    let sumSquares = 0;
    let count = 0;
    for (let y = 0; y < canvas.height; y += strideY) {
      for (let x = 0; x < canvas.width; x += strideX) {
        const offset = (y * canvas.width + x) * 4;
        const red = pixels[offset];
        const green = pixels[offset + 1];
        const blue = pixels[offset + 2];
        colors.add(((red >> 3) << 10) | ((green >> 3) << 5) | (blue >> 3));
        const luma = (0.2126 * red) + (0.7152 * green) + (0.0722 * blue);
        minLuma = Math.min(minLuma, luma);
        maxLuma = Math.max(maxLuma, luma);
        sum += luma;
        sumSquares += luma * luma;
        count += 1;
      }
    }
    if (count === 0) return false;
    const mean = sum / count;
    const stdDev = Math.sqrt(Math.max(0, sumSquares / count - mean * mean));
    if (colors.size < 12 || (maxLuma - minLuma) < 12 || stdDev < 1.5) return false;
    return {
      width: canvas.width,
      height: canvas.height,
      uniqueColors: colors.size,
      lumaRange: Number((maxLuma - minLuma).toFixed(2)),
      lumaStdDev: Number(stdDev.toFixed(2)),
    };
  }, null, { timeout, polling: 100 }));

  const metrics = await monitor.guard(handle.jsonValue());
  await monitor.guard(handle.dispose());
  if (!metrics) throw new Error('WebGL canvas did not produce non-uniform pixels');
  return metrics;
}

async function readPct(page, monitor) {
  const text = await monitor.guard(page.locator('#pct').innerText());
  const match = String(text).trim().match(/^(-?\d+(?:\.\d+)?)\s*%$/);
  if (!match) throw new Error(`#pct does not contain a percentage: ${JSON.stringify(text)}`);
  return Number(match[1]);
}

async function takeScreenshot(page, outDir, filename, summary, monitor) {
  const screenshotPath = path.join(outDir, filename);
  await monitor.guard(page.screenshot({
    path: screenshotPath,
    type: 'png',
    fullPage: false,
    animations: 'allow',
    scale: 'device',
    caret: 'hide',
  }));
  const stat = await fsp.stat(screenshotPath);
  if (!stat.isFile() || stat.size < 1024) {
    throw new Error(`Screenshot is missing or suspiciously small: ${screenshotPath}`);
  }
  summary.screenshots.push(screenshotPath);
  return { path: screenshotPath, bytes: stat.size };
}

async function performSmoothDrag(page, start, end, monitor) {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let step = 1; step <= 14; step += 1) {
    const linear = step / 14;
    const eased = linear * linear * (3 - (2 * linear));
    await page.mouse.move(
      start.x + ((end.x - start.x) * eased),
      start.y + ((end.y - start.y) * eased),
    );
    await monitor.guard(page.waitForTimeout(12));
  }
  await page.mouse.up();
  await monitor.guard(page.waitForTimeout(120));
}

async function isToppingsUnlocked(page, monitor) {
  return monitor.guard(page.evaluate(() => {
    const tops = document.querySelector('#tops');
    const brag = document.querySelector('#brag');
    if (!tops || !brag || tops.hidden || brag.disabled) return false;
    const style = globalThis.getComputedStyle(tops);
    return tops.getClientRects().length > 0
      && style.display !== 'none'
      && style.visibility !== 'hidden';
  }));
}

async function closeDialog(page, dialogSelector, closeSelector, monitor) {
  const closeButton = page.locator(closeSelector);
  if (await closeButton.count()) {
    await monitor.guard(closeButton.click());
  } else {
    await monitor.guard(page.keyboard.press('Escape'));
  }
  await monitor.guard(page.waitForFunction((selector) => {
    const dialog = document.querySelector(selector);
    return dialog && !dialog.open;
  }, dialogSelector, { timeout: 5_000 }));
}

async function readTitle(page, monitor) {
  const text = await monitor.guard(page.locator('#ttl').textContent());
  return String(text || '').replace(/\s+/g, ' ').trim();
}

async function runSuite({ browser, baseUrl, outDir, summary, monitor, contexts }) {
  const runCheck = async (name, test) => {
    const check = { name, passed: false };
    summary.checks.push(check);
    try {
      const details = await test();
      monitor.assertHealthy();
      check.passed = true;
      if (details !== undefined) check.details = details;
      return details;
    } catch (error) {
      check.error = errorInfo(error);
      summary.failures.push({ test: name, ...errorInfo(error) });
      throw error;
    }
  };

  const desktopContext = await createMonitoredContext(browser, {
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    hasTouch: false,
    reducedMotion: 'no-preference',
  }, monitor, contexts);
  const page = await monitor.guard(desktopContext.newPage());
  monitor.attach(page);
  await monitor.guard(page.goto(baseUrl, { waitUntil: 'load', timeout: 25_000 }));

  let initialPct = 0;
  await runCheck('desktop_initial', async () => {
    const canvas = await waitForRenderedCanvas(page, monitor);
    initialPct = await readPct(page, monitor);
    if (initialPct < 0 || initialPct > 10) {
      throw new Error(`Initial #pct must be within 0%..10%, received ${initialPct}%`);
    }
    const screenshot = await takeScreenshot(page, outDir, '01_desktop_initial.png', summary, monitor);
    return { initialPct, canvas, screenshot };
  });

  await runCheck('desktop_mouse_peel', async () => {
    const box = await monitor.guard(page.locator('#c').boundingBox());
    if (!box || box.width < 100 || box.height < 100) {
      throw new Error('Canvas bounding box is unavailable or too small');
    }
    const centerX = box.x + (box.width / 2);
    const centerY = box.y + (box.height / 2);
    const spanX = Math.min(box.width * 0.22, 250);
    const spanY = Math.min(box.height * 0.13, 120);
    const drags = [
      { start: [-0.78, -0.08], end: [0.82, 0.10] },
      { start: [-0.84, 0.16], end: [0.76, -0.14] },
      { start: [-0.70, -0.52], end: [0.74, 0.48] },
      { start: [-0.76, 0.58], end: [0.70, -0.50] },
    ];
    for (const drag of drags) {
      await performSmoothDrag(page, {
        x: centerX + (spanX * drag.start[0]),
        y: centerY + (spanY * drag.start[1]),
      }, {
        x: centerX + (spanX * drag.end[0]),
        y: centerY + (spanY * drag.end[1]),
      }, monitor);
    }
    const peeledPct = await readPct(page, monitor);
    if (!(peeledPct > initialPct)) {
      throw new Error(`Real mouse peeling did not increase #pct (initial ${initialPct}%, after drags ${peeledPct}%)`);
    }
    const screenshot = await takeScreenshot(page, outDir, '02_desktop_mid_peel.png', summary, monitor);
    return { initialPct, peeledPct, drags: drags.length, intermediateStepsPerDrag: 14, screenshot };
  });

  await runCheck('desktop_toppings', async () => {
    let quickClicks = 0;
    while (quickClicks < 6 && !(await isToppingsUnlocked(page, monitor))) {
      await monitor.guard(page.locator('#quick').click());
      quickClicks += 1;
      await monitor.guard(page.waitForTimeout(300));
    }
    if (!(await isToppingsUnlocked(page, monitor))) {
      await monitor.guard(page.waitForFunction(() => {
        const tops = document.querySelector('#tops');
        const brag = document.querySelector('#brag');
        if (!tops || !brag || tops.hidden || brag.disabled) return false;
        const style = getComputedStyle(tops);
        return tops.getClientRects().length > 0
          && style.display !== 'none'
          && style.visibility !== 'hidden';
      }, null, { timeout: 4_000 }));
    }
    if (!(await isToppingsUnlocked(page, monitor))) {
      throw new Error(`#quick did not unlock #tops and #brag after ${quickClicks} clicks`);
    }

    for (const selector of ['#t0', '#t1', '#t3']) {
      await monitor.guard(page.locator(selector).click());
    }
    await monitor.guard(page.waitForTimeout(550));
    const screenshot = await takeScreenshot(page, outDir, '03_desktop_toppings.png', summary, monitor);
    return { quickClicks, toppings: ['butter', 'cheese', 'sourcream'], screenshot };
  });

  await runCheck('brag_and_shelf', async () => {
    await monitor.guard(page.locator('#brag').click());
    await monitor.guard(page.waitForFunction(() => {
      const dialog = document.querySelector('#card');
      return dialog && dialog.open;
    }, null, { timeout: 5_000 }));
    await monitor.guard(page.waitForFunction(() => {
      const image = document.querySelector('#pic');
      return image && image.complete && image.naturalWidth >= 1000;
    }, null, { timeout: 8_000 }));
    const cardImage = await monitor.guard(page.locator('#pic').evaluate((image) => ({
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight,
      srcLength: String(image.src || '').length,
    })));
    const cardScreenshot = await takeScreenshot(page, outDir, '04_brag_card.png', summary, monitor);
    await closeDialog(page, '#card', '#bshut', monitor);

    await monitor.guard(page.locator('#all').click());
    await monitor.guard(page.waitForFunction(() => {
      const dialog = document.querySelector('#shelf');
      return dialog && dialog.open;
    }, null, { timeout: 5_000 }));
    await monitor.guard(page.waitForFunction(() => {
      const grid = document.querySelector('#shelf #grid');
      if (!grid) return false;
      return grid.querySelectorAll('.shelf-card, article, [data-shelf-entry], img').length >= 1;
    }, null, { timeout: 5_000 }));
    const shelfEntries = await monitor.guard(page.locator('#shelf #grid').evaluate((grid) => (
      grid.querySelectorAll('.shelf-card, article, [data-shelf-entry], img').length
    )));
    if (shelfEntries < 1) throw new Error('Shelf dialog displays no saved potato entries');
    const shelfScreenshot = await takeScreenshot(page, outDir, '05_shelf_dialog.png', summary, monitor);
    await closeDialog(page, '#shelf', '#shut', monitor);
    return { cardImage, shelfEntries, cardScreenshot, shelfScreenshot };
  });

  await runCheck('language_switch', async () => {
    const sequence = ['zh', 'en', 'ja', 'ko', 'zh'];
    const titles = {};
    let initialZhTitle = null;
    let previous = await readTitle(page, monitor);

    for (let index = 0; index < sequence.length; index += 1) {
      const lang = sequence[index];
      const button = page.locator(`#lang button[data-l="${lang}"], #lang button[data-lang="${lang}"]`).first();
      if (!(await button.count())) throw new Error(`Missing language button: ${lang}`);
      await monitor.guard(button.click());
      if (!(index === 0 && lang === 'zh')) {
        await monitor.guard(page.waitForFunction((before) => {
          const title = document.querySelector('#ttl');
          return title && title.textContent.replace(/\s+/g, ' ').trim() !== before;
        }, previous, { timeout: 4_000 }));
      }
      const title = await readTitle(page, monitor);
      if (!title) throw new Error(`#ttl is empty after switching to ${lang}`);
      if (index === 0 && lang === 'zh') initialZhTitle = title;
      titles[lang] = title;
      previous = title;
    }

    const distinctTitles = new Set(['zh', 'en', 'ja', 'ko'].map((lang) => titles[lang]));
    if (distinctTitles.size !== 4) {
      throw new Error(`Language titles are not distinct: ${JSON.stringify(titles)}`);
    }
    if (previous !== initialZhTitle) throw new Error('Final zh title did not return to the initial zh title');
    monitor.assertHealthy();
    return { sequence, titles, distinctTitles: distinctTitles.size };
  });

  await runCheck('mobile_portrait', async () => {
    const mobileContext = await createMonitoredContext(browser, {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      locale: 'zh-CN',
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'no-preference',
    }, monitor, contexts);
    const mobilePage = await monitor.guard(mobileContext.newPage());
    monitor.attach(mobilePage);
    await monitor.guard(mobilePage.goto(baseUrl, { waitUntil: 'load', timeout: 25_000 }));
    const canvas = await waitForRenderedCanvas(mobilePage, monitor, 15_000);
    const layout = await monitor.guard(mobilePage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      bodyScrollWidth: document.body?.scrollWidth ?? document.documentElement.scrollWidth,
    })));
    if (!(layout.scrollWidth <= layout.innerWidth)) {
      throw new Error(`Horizontal overflow: scrollWidth=${layout.scrollWidth}, innerWidth=${layout.innerWidth}`);
    }
    const screenshot = await takeScreenshot(mobilePage, outDir, '06_mobile_portrait.png', summary, monitor);
    return { viewport: { width: 390, height: 844 }, layout, canvas, screenshot };
  });
}

function finalizeSummary(summary, startedAt, cleanupErrors) {
  summary.durationMs = Date.now() - startedAt;
  if (cleanupErrors.length) {
    summary.failures.push(...cleanupErrors.map((error) => ({ test: 'cleanup', ...errorInfo(error) })));
  }
  const attempted = new Set(summary.checks.map((check) => check.name));
  summary.notRun = CHECK_NAMES.filter((name) => !attempted.has(name));
  summary.passed = summary.failures.length === 0
    && summary.notRun.length === 0
    && summary.checks.length === CHECK_NAMES.length
    && summary.checks.every((check) => check.passed)
    && summary.consoleErrors.length === 0
    && summary.pageErrors.length === 0
    && summary.httpErrors.length === 0
    && summary.requestFailures.length === 0;
  return summary;
}

async function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.includes('--help') || rawArgs.includes('-h')) {
    console.log(usage());
    return 0;
  }

  const startedAt = Date.now();
  const summary = {
    passed: false,
    checks: [],
    consoleErrors: [],
    pageErrors: [],
    http404s: [],
    httpErrors: [],
    requestFailures: [],
    screenshots: [],
    failures: [],
    notRun: [...CHECK_NAMES],
  };
  const monitor = createMonitor(summary);
  const contexts = [];
  const cleanupErrors = [];
  let serverInfo = null;
  let browser = null;

  try {
    const options = parseArgs(rawArgs);

    const site = await resolveSiteRoot(options.dir);
    const outDir = path.resolve(process.cwd(), options.out);
    await fsp.mkdir(outDir, { recursive: true });
    summary.site = { root: site.root, outDir, usedFallback: site.fallback };

    serverInfo = await startStaticServer(site.root, monitor.recordHttpError);
    summary.site.url = serverInfo.url;

    const launch = await launchChromium();
    browser = launch.browser;
    summary.browser = {
      engine: 'chromium',
      package: launch.package,
      version: launch.version,
      source: launch.source,
      executablePath: launch.executablePath,
      browserVersion: browser.version(),
    };

    await runSuite({
      browser,
      baseUrl: serverInfo.url,
      outDir,
      summary,
      monitor,
      contexts,
    });
    monitor.assertHealthy();
    if (summary.httpErrors.length) {
      throw new Error(`Observed ${summary.httpErrors.length} HTTP error response(s)`);
    }
    if (summary.requestFailures.length) {
      throw new Error(`Observed ${summary.requestFailures.length} failed browser request(s)`);
    }
  } catch (error) {
    const failedCheck = summary.failures.some((failure) => CHECK_NAMES.includes(failure.test));
    if (!failedCheck) {
      summary.failures.push({ test: 'harness', ...errorInfo(error) });
    }
  } finally {
    monitor.setShuttingDown();

    const contextResults = await Promise.allSettled(contexts.map((context) => context.close()));
    for (const result of contextResults) {
      if (result.status === 'rejected') cleanupErrors.push(result.reason);
    }
    if (browser) {
      try {
        await browser.close();
      } catch (error) {
        cleanupErrors.push(error);
      }
    }
    if (serverInfo?.server) {
      try {
        await closeServer(serverInfo.server);
        summary.site.serverClosed = true;
      } catch (error) {
        cleanupErrors.push(error);
        if (summary.site) summary.site.serverClosed = false;
      }
    }

    finalizeSummary(summary, startedAt, cleanupErrors);
    console.log(JSON.stringify(summary, null, 2));
  }

  return summary.passed ? 0 : 1;
}

process.exitCode = await main();
