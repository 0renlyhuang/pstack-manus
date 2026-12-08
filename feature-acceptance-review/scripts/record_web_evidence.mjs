#!/usr/bin/env node
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    plan: '',
    out: '',
    baseUrl: '',
    only: null,
    round: null,
    viewport: null,
    chrome: process.env.CHROME_PATH || '',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const t = argv[i];
    if (t === '--plan' && argv[i + 1]) args.plan = path.resolve(argv[++i]);
    else if (t === '--out' && argv[i + 1]) args.out = path.resolve(argv[++i]);
    else if (t === '--base-url' && argv[i + 1]) args.baseUrl = argv[++i];
    else if (t === '--only' && argv[i + 1]) {
      args.only = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (t === '--round' && argv[i + 1]) args.round = Number.parseInt(argv[++i], 10);
    else if (t === '--viewport' && argv[i + 1]) args.viewport = argv[++i];
    else if (t === '--chrome' && argv[i + 1]) args.chrome = argv[++i];
  }
  if (!args.plan) {
    console.error('Usage: node record_web_evidence.mjs --plan <acceptance-plan.json> [--out <dir>] [--base-url <url>] [--only F-01,F-02]');
    process.exit(1);
  }
  if (!args.out) args.out = path.dirname(args.plan);
  return args;
}

function findChromeBinary(explicitPath) {
  if (explicitPath && existsSync(explicitPath)) return explicitPath;
  const home = os.homedir();
  const candidates = [];

  for (const cacheRoot of [
    path.join(home, 'Library/Caches/ms-playwright'),
    path.join(home, '.cache/ms-playwright'),
  ]) {
    if (existsSync(cacheRoot)) {
      const dirs = readdirSync(cacheRoot).filter((d) => d.startsWith('chromium-')).sort().reverse();
      for (const d of dirs) {
        candidates.push(
          path.join(cacheRoot, d, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
          path.join(cacheRoot, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
          path.join(cacheRoot, d, 'chrome-mac/Chromium.app/Contents/MacOS/Chromium'),
          path.join(cacheRoot, d, 'chrome-linux/chrome')
        );
      }
    }
  }

  candidates.push(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  );

  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error('Chrome/Chromium binary not found. Set CHROME_PATH or install Chrome/Playwright Chromium.');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', (e) => reject(new Error('CDP WebSocket error: ' + (e.message || e))), { once: true });
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.id) {
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) entry.reject(new Error(`${msg.error.message} (${msg.error.code})`));
          else entry.resolve(msg.result);
        }
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method);
        if (handlers) {
          for (const h of handlers) h(msg.params);
        }
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
    return () => this.listeners.get(method)?.delete(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.close();
  }
}

async function launchChrome(chromeBin, width, height) {
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'acceptance-chrome-'));
  const proc = spawn(
    chromeBin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      `--window-size=${width},${height}`,
      '--hide-scrollbars',
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  const debugPort = await new Promise((resolve, reject) => {
    let stderrBuf = '';
    const timer = setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools port. stderr: ' + stderrBuf)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf-8');
      const m = stderrBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        clearTimeout(timer);
        resolve(Number.parseInt(m[1], 10));
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}). stderr: ${stderrBuf}`));
    });
  });

  return {
    proc,
    port: debugPort,
    async shutdown() {
      try { proc.kill('SIGTERM'); } catch {}
      await sleep(250);
      try { proc.kill('SIGKILL'); } catch {}
      await fs.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
    },
  };
}

async function openTargetPage(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  if (!res.ok) throw new Error(`Failed to open CDP tab: HTTP ${res.status}`);
  const target = await res.json();
  const cdp = new CDPClient(target.webSocketDebuggerUrl);
  await cdp.connect();
  return { cdp, targetId: target.id };
}

async function closeTargetPage(port, targetId, cdp) {
  cdp.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${targetId}`).catch(() => {});
}

const OVERLAY_INSTALL_JS = `(() => {
  if (window.__accOverlayInstalled) return;
  window.__accOverlayInstalled = true;

  const badge = document.createElement('div');
  badge.id = '__acc_step_badge';
  Object.assign(badge.style, {
    position: 'fixed', top: '14px', right: '14px', zIndex: '2147483647',
    background: 'rgba(17, 24, 39, 0.88)', color: '#ffffff',
    padding: '7px 13px', borderRadius: '999px', fontSize: '13px', fontWeight: '600',
    fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif',
    boxShadow: '0 6px 20px rgba(0,0,0,0.22)', pointerEvents: 'none',
    maxWidth: '420px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
  });
  badge.textContent = '准备验收...';
  document.documentElement.appendChild(badge);

  const cursor = document.createElement('div');
  cursor.id = '__acc_cursor';
  Object.assign(cursor.style, {
    position: 'fixed', left: '-40px', top: '-40px', width: '16px', height: '16px',
    borderRadius: '50%', border: '2.5px solid #1f5eff', background: 'rgba(31, 94, 255, 0.25)',
    transform: 'translate(-50%, -50%)', zIndex: '2147483646', pointerEvents: 'none',
    transition: 'left 0.16s ease, top 0.16s ease',
  });
  document.documentElement.appendChild(cursor);

  window.__accSetStep = (text) => { badge.style.display = text ? 'block' : 'none'; badge.textContent = text || ''; };
  window.__accSetVisible = (visible) => {
    badge.style.display = visible ? 'block' : 'none';
    cursor.style.display = visible ? 'block' : 'none';
  };
  window.__accMoveCursor = (x, y) => { cursor.style.left = x + 'px'; cursor.style.top = y + 'px'; };
  window.__accRipple = (x, y) => {
    const r = document.createElement('div');
    Object.assign(r.style, {
      position: 'fixed', left: x + 'px', top: y + 'px', width: '14px', height: '14px',
      borderRadius: '50%', border: '3px solid #1f5eff', background: 'rgba(31, 94, 255, 0.2)',
      transform: 'translate(-50%, -50%) scale(1)', opacity: '1', zIndex: '2147483645',
      pointerEvents: 'none', transition: 'transform 0.35s ease-out, opacity 0.35s ease-out',
    });
    document.documentElement.appendChild(r);
    requestAnimationFrame(() => { r.style.transform = 'translate(-50%, -50%) scale(2.8)'; r.style.opacity = '0'; });
    setTimeout(() => r.remove(), 380);
  };
})();`;

async function evalInPage(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) {
    throw new Error('Page eval error: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
  }
  return result.result ? result.result.value : undefined;
}

const KEY_DEFS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
  Delete: { key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 },
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
  ' ': { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
};

async function dispatchKey(cdp, key) {
  const def = KEY_DEFS[key] || {
    key,
    code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
    windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0,
    text: key.length === 1 ? key : undefined,
  };
  await cdp.send('Input.dispatchKeyEvent', {
    type: def.text ? 'keyDown' : 'rawKeyDown',
    key: def.key,
    code: def.code,
    windowsVirtualKeyCode: def.windowsVirtualKeyCode,
    text: def.text,
    unmodifiedText: def.text,
  });
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: def.key,
    code: def.code,
    windowsVirtualKeyCode: def.windowsVirtualKeyCode,
  });
}

async function getElementCenter(cdp, selector) {
  const box = await evalInPage(
    cdp,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      let r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth) {
        el.scrollIntoView({ block: 'center', inline: 'center' });
        r = el.getBoundingClientRect();
      }
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`
  );
  if (!box) throw new Error(`Element not found for selector: ${selector}`);
  return box;
}

async function waitForSelector(cdp, selector, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await evalInPage(
      cdp,
      `(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        const style = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      })()`
    );
    if (ok) return;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for selector: ${selector}`);
}

async function runAssertions(cdp, asserts = []) {
  const details = [];
  let allPassed = true;
  for (const a of asserts) {
    let passed = false;
    let message = a.label || '';
    if (a.type === 'textEquals') {
      const actual = await evalInPage(cdp, `document.querySelector(${JSON.stringify(a.selector)})?.textContent.trim() ?? null`);
      passed = actual === a.expected;
      message = message || `${a.selector} 文本等于 "${a.expected}"（实际："${actual}"）`;
    } else if (a.type === 'textContains') {
      const actual = await evalInPage(cdp, `document.querySelector(${JSON.stringify(a.selector)})?.textContent.trim() ?? ''`);
      passed = typeof actual === 'string' && actual.includes(a.expected);
      message = message || `${a.selector} 包含 "${a.expected}"（实际："${actual}"）`;
    } else if (a.type === 'visible') {
      passed = Boolean(
        await evalInPage(
          cdp,
          `(() => { const el = document.querySelector(${JSON.stringify(a.selector)}); if (!el) return false; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; })()`
        )
      );
      message = message || `${a.selector} 可见`;
    } else if (a.type === 'hidden') {
      passed = Boolean(
        await evalInPage(
          cdp,
          `(() => { const el = document.querySelector(${JSON.stringify(a.selector)}); if (!el) return true; const s = getComputedStyle(el); return s.display === 'none' || s.visibility === 'hidden' || el.hidden; })()`
        )
      );
      message = message || `${a.selector} 隐藏`;
    } else if (a.type === 'countEquals') {
      const count = await evalInPage(cdp, `document.querySelectorAll(${JSON.stringify(a.selector)}).length`);
      passed = count === a.expected;
      message = message || `${a.selector} 数量等于 ${a.expected}（实际：${count}）`;
    } else if (a.type === 'valueEquals') {
      const actual = await evalInPage(cdp, `document.querySelector(${JSON.stringify(a.selector)})?.value ?? null`);
      passed = actual === a.expected;
      message = message || `${a.selector} 输入值等于 "${a.expected}"（实际："${actual}"）`;
    } else if (a.type === 'evalTruthy') {
      passed = Boolean(await evalInPage(cdp, `Boolean(${a.script})`));
      message = message || `表达式成立：${a.script}`;
    } else {
      passed = false;
      message = `未知断言类型: ${a.type}`;
    }
    if (!passed) allPassed = false;
    details.push({ passed, message });
  }
  const passCount = details.filter((d) => d.passed).length;
  return {
    passed: allPassed,
    summary: details.length ? `${passCount}/${details.length} 断言通过` : '无自动断言',
    details,
  };
}

async function encodeFramesToMp4(frames, tmpDir, outMp4) {
  if (!frames.length) throw new Error('No frames captured for video encoding');
  const lines = [];
  let totalDur = 0;
  for (let i = 0; i < frames.length; i += 1) {
    const f = frames[i];
    const next = frames[i + 1];
    let dur = next ? (next.ts - f.ts) / 1000 : 0.9;
    dur = Math.max(0.05, Math.min(1.6, dur));
    totalDur += dur;
    lines.push(`file '${f.file.replace(/'/g, "'\\''")}'`);
    lines.push(`duration ${dur.toFixed(3)}`);
  }
  const last = frames[frames.length - 1];
  lines.push(`file '${last.file.replace(/'/g, "'\\''")}'`);

  const listPath = path.join(tmpDir, 'frames.txt');
  await fs.writeFile(listPath, lines.join('\n') + '\n', 'utf-8');

  execFileSync(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listPath,
      '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'fast', '-crf', '22',
      '-r', '24', '-movflags', '+faststart', outMp4,
    ],
    { stdio: 'inherit' }
  );
  return Number(totalDur.toFixed(1));
}

async function recordWebFeature({ chromePort, feature, baseUrl, viewport, mediaDir }) {
  const { cdp, targetId } = await openTargetPage(chromePort);
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `acc-${feature.id}-`));
  const frames = [];
  let frameIdx = 0;
  let recording = true;
  let capturing = false;

  async function captureExplicitFrame() {
    if (capturing) return;
    capturing = true;
    try {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
      const file = path.join(tmpDir, `frame_${String(frameIdx++).padStart(5, '0')}.jpg`);
      await fs.writeFile(file, Buffer.from(shot.data, 'base64'));
      frames.push({ file, ts: Date.now() });
    } finally {
      capturing = false;
    }
  }

  let ticker = null;

  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: false,
    });

    const actions = feature.actions || [{ type: 'goto', url: '/' }];
    const resolveUrl = (u) => (!u ? baseUrl : /^https?:\/\//i.test(u) ? u : new URL(u, baseUrl).toString());

    const navigateAndSetup = async (url) => {
      const loadDone = new Promise((resolve) => {
        const off = cdp.on('Page.loadEventFired', () => { off(); resolve(); });
        setTimeout(resolve, 6000);
      });
      await cdp.send('Page.navigate', { url });
      await loadDone;
      await sleep(220);
      await evalInPage(cdp, OVERLAY_INSTALL_JS);
      await evalInPage(cdp, `window.__accSetStep(${JSON.stringify(`${feature.id} · ${feature.title}`)})`);
    };

    await navigateAndSetup(resolveUrl(actions[0]?.type === 'goto' ? actions[0].url : '/'));
    await captureExplicitFrame();
    ticker = setInterval(() => {
      if (recording) captureExplicitFrame().catch(() => {});
    }, 85);
    await sleep(320);

    const startIdx = actions[0]?.type === 'goto' ? 1 : 0;
    for (let i = startIdx; i < actions.length; i += 1) {
      const act = actions[i];
      if (act.label) {
        await evalInPage(cdp, `window.__accSetStep && window.__accSetStep(${JSON.stringify(`${feature.id} · ${act.label}`)})`);
      }

      if (act.type === 'goto') {
        await navigateAndSetup(resolveUrl(act.url));
      } else if (act.type === 'click') {
        await waitForSelector(cdp, act.selector, act.timeoutMs || 5000);
        const box = await getElementCenter(cdp, act.selector);
        await evalInPage(cdp, `window.__accMoveCursor(${box.x}, ${box.y})`);
        await sleep(150);
        await evalInPage(cdp, `window.__accRipple(${box.x}, ${box.y})`);
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
        await sleep(act.pauseMs ?? 230);
      } else if (act.type === 'hover') {
        await waitForSelector(cdp, act.selector, act.timeoutMs || 5000);
        const box = await getElementCenter(cdp, act.selector);
        await evalInPage(cdp, `window.__accMoveCursor(${box.x}, ${box.y})`);
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
        await sleep(act.pauseMs ?? 230);
      } else if (act.type === 'fill') {
        await waitForSelector(cdp, act.selector, act.timeoutMs || 5000);
        const box = await getElementCenter(cdp, act.selector);
        await evalInPage(cdp, `window.__accMoveCursor(${box.x}, ${box.y}); window.__accRipple(${box.x}, ${box.y});`);
        await evalInPage(
          cdp,
          `(() => {
            const el = document.querySelector(${JSON.stringify(act.selector)});
            el.focus(); el.value = ${JSON.stringify(act.value ?? '')};
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          })()`
        );
        await sleep(act.pauseMs ?? 250);
      } else if (act.type === 'type') {
        if (act.selector) {
          await waitForSelector(cdp, act.selector, act.timeoutMs || 5000);
          const box = await getElementCenter(cdp, act.selector);
          await evalInPage(cdp, `window.__accMoveCursor(${box.x}, ${box.y}); window.__accRipple(${box.x}, ${box.y});`);
          await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
        }
        for (const ch of String(act.text ?? '')) {
          await dispatchKey(cdp, ch);
          await sleep(act.delayMs ?? 85);
        }
        await sleep(act.pauseMs ?? 200);
      } else if (act.type === 'press') {
        await dispatchKey(cdp, act.key);
        await sleep(act.pauseMs ?? 210);
      } else if (act.type === 'wait') {
        await sleep(act.ms ?? 380);
      } else if (act.type === 'waitForSelector') {
        await waitForSelector(cdp, act.selector, act.timeoutMs || 5000);
      } else if (act.type === 'scroll') {
        await evalInPage(
          cdp,
          act.selector
            ? `document.querySelector(${JSON.stringify(act.selector)})?.scrollIntoView({ behavior: 'smooth', block: 'center' })`
            : `window.scrollTo({ top: ${Number(act.y || 0)}, behavior: 'smooth' })`
        );
        await sleep(act.pauseMs ?? 320);
      } else if (act.type === 'eval') {
        await evalInPage(cdp, act.script);
        await sleep(act.pauseMs ?? 180);
      }

      await captureExplicitFrame();
    }

    const autoCheck = await runAssertions(cdp, feature.asserts || []);
    await evalInPage(
      cdp,
      `window.__accSetStep && window.__accSetStep(${JSON.stringify(
        `${feature.id} · ${autoCheck.passed ? '校验通过' : '校验未通过'} (${autoCheck.summary})`
      )})`
    );
    await captureExplicitFrame();
    await sleep(500);
    await captureExplicitFrame();

    recording = false;
    if (ticker) clearInterval(ticker);
    while (capturing) await sleep(20);

    await evalInPage(cdp, 'window.__accSetVisible && window.__accSetVisible(false)').catch(() => {});
    await sleep(80);
    const pngRes = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const pngName = `${feature.id}.png`;
    await fs.writeFile(path.join(mediaDir, pngName), Buffer.from(pngRes.data, 'base64'));

    const mp4Name = `${feature.id}.mp4`;
    const durationSec = await encodeFramesToMp4(frames, tmpDir, path.join(mediaDir, mp4Name));

    return {
      id: feature.id,
      surface: feature.surface || 'web',
      recordedAt: new Date().toISOString(),
      videoPath: `media/${mp4Name}`,
      screenshotPath: `media/${pngName}`,
      durationSec,
      autoCheck,
      terminalOutput: '',
      captureNotes: '',
    };
  } finally {
    recording = false;
    if (ticker) clearInterval(ticker);
    await closeTargetPage(chromePort, targetId, cdp);
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function readJsonSafe(p, fallback) {
  try { return JSON.parse(await fs.readFile(p, 'utf-8')); } catch { return fallback; }
}

async function archiveReverifiedFeedback(outDir, updatedIds, newRound) {
  const fbPath = path.join(outDir, 'acceptance-feedback.json');
  const fb = await readJsonSafe(fbPath, null);
  if (!fb || !fb.items) return;

  let changed = false;
  for (const id of updatedIds) {
    const item = fb.items[id];
    if (item && (item.status === 'fail' || item.status === 'adjust')) {
      item.history = Array.isArray(item.history) ? item.history : [];
      item.history.push({ round: item.round || fb.round || 1, status: item.status, comment: item.comment || '', updatedAt: item.updatedAt || '' });
      item.status = 'pending';
      item.comment = '';
      item.round = newRound;
      item.updatedAt = new Date().toISOString();
      changed = true;
    }
  }
  if (changed) {
    fb.round = newRound;
    fb.updatedAt = new Date().toISOString();
    await fs.writeFile(fbPath, JSON.stringify(fb, null, 2) + '\n', 'utf-8');
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const plan = JSON.parse(await fs.readFile(args.plan, 'utf-8'));
  const baseUrl = args.baseUrl || plan.baseUrl;
  if (!baseUrl) throw new Error('Missing --base-url or plan.baseUrl');

  let viewport = plan.viewport || { width: 1280, height: 800 };
  if (args.viewport && /^\d+x\d+$/.test(args.viewport)) {
    const [w, h] = args.viewport.split('x').map(Number);
    viewport = { width: w, height: h };
  }

  const mediaDir = path.join(args.out, 'media');
  await fs.mkdir(mediaDir, { recursive: true });

  const evidencePath = path.join(args.out, 'acceptance-evidence.json');
  const existing = await readJsonSafe(evidencePath, { project: plan.project || '', round: 0, generatedAt: '', updatedIds: [], items: {} });

  const targetFeatures = (plan.features || []).filter((f) => (!f.surface || f.surface === 'web') && (!args.only || args.only.has(f.id)));
  if (!targetFeatures.length) {
    console.log('No matching web features to record.');
    return;
  }

  const nextRound = args.round || (existing.round ? existing.round + (args.only ? 1 : 0) : 1) || 1;
  const chromeBin = findChromeBinary(args.chrome);
  console.log(`Using Chrome: ${chromeBin}`);

  const chrome = await launchChrome(chromeBin, viewport.width, viewport.height);
  const updatedIds = [];

  try {
    for (const feature of targetFeatures) {
      process.stdout.write(`Recording ${feature.id} (${feature.title})... `);
      const record = await recordWebFeature({ chromePort: chrome.port, feature, baseUrl, viewport, mediaDir });
      record.round = nextRound;
      existing.items[feature.id] = record;
      updatedIds.push(feature.id);
      console.log(`${record.autoCheck.passed ? 'PASS' : 'FAIL'} (${record.durationSec}s)`);
    }
  } finally {
    await chrome.shutdown();
  }

  existing.project = plan.project || existing.project;
  existing.round = nextRound;
  existing.generatedAt = new Date().toISOString();
  existing.updatedIds = updatedIds;

  await fs.writeFile(evidencePath, JSON.stringify(existing, null, 2) + '\n', 'utf-8');
  if (nextRound > 1) await archiveReverifiedFeedback(args.out, updatedIds, nextRound);
  console.log(`Saved evidence for ${updatedIds.length} web feature(s) to ${evidencePath} (round ${nextRound})`);
}

main().catch((err) => { console.error(err); process.exit(1); });
