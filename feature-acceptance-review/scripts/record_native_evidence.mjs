#!/usr/bin/env node
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function parseArgs(argv) {
  const args = { plan: '', out: '', only: null, round: null, chrome: process.env.CHROME_PATH || '' };
  for (let i = 0; i < argv.length; i += 1) {
    const t = argv[i];
    if (t === '--plan' && argv[i + 1]) args.plan = path.resolve(argv[++i]);
    else if (t === '--out' && argv[i + 1]) args.out = path.resolve(argv[++i]);
    else if (t === '--only' && argv[i + 1]) args.only = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    else if (t === '--round' && argv[i + 1]) args.round = Number.parseInt(argv[++i], 10);
    else if (t === '--chrome' && argv[i + 1]) args.chrome = argv[++i];
  }
  if (!args.plan) {
    console.error('Usage: node record_native_evidence.mjs --plan <acceptance-plan.json> [--out <dir>] [--only F-09,F-10]');
    process.exit(1);
  }
  if (!args.out) args.out = path.dirname(args.plan);
  return args;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChromeBinary(explicitPath) {
  if (explicitPath && existsSync(explicitPath)) return explicitPath;
  const home = os.homedir();
  const candidates = [];
  for (const cacheRoot of [path.join(home, 'Library/Caches/ms-playwright'), path.join(home, '.cache/ms-playwright')]) {
    if (existsSync(cacheRoot)) {
      const dirs = readdirSync(cacheRoot).filter((d) => d.startsWith('chromium-')).sort().reverse();
      for (const d of dirs) {
        candidates.push(
          path.join(cacheRoot, d, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
          path.join(cacheRoot, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
          path.join(cacheRoot, d, 'chrome-linux/chrome')
        );
      }
    }
  }
  candidates.push(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium'
  );
  return candidates.find((p) => existsSync(p)) || '';
}

function transcodeToWebMp4(inputPath, outMp4) {
  execFileSync(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error', '-i', inputPath,
      '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'fast', '-crf', '22',
      '-movflags', '+faststart', outMp4,
    ],
    { stdio: 'inherit' }
  );
}

function getDurationSec(mp4Path) {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', mp4Path],
      { encoding: 'utf-8' }
    ).trim();
    const val = Number.parseFloat(out);
    return Number.isFinite(val) ? Number(val.toFixed(1)) : 0;
  } catch {
    return 0;
  }
}

function extractLastFramePng(mp4Path, outPng) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-sseof', '-0.2', '-i', mp4Path, '-frames:v', '1', outPng], { stdio: 'inherit' });
}

function runShell(cmd, cwd) {
  const started = Date.now();
  const res = spawnSync(cmd, { cwd: cwd || process.cwd(), shell: true, encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024 });
  return { cmd, exitCode: res.status ?? 1, stdout: res.stdout || '', stderr: res.stderr || '', durationMs: Date.now() - started };
}

function getMacWindowRegion(appName) {
  if (!appName) return null;
  try {
    const script = `tell application "System Events" to tell process "${appName.replace(/"/g, '\\"')}" to get {position, size} of front window`;
    const out = execFileSync('osascript', ['-e', script], { encoding: 'utf-8' }).trim();
    const nums = out.match(/-?\d+/g);
    if (nums && nums.length >= 4) return `${nums[0]},${nums[1]},${nums[2]},${nums[3]}`;
  } catch {}
  return null;
}

async function stopGracefully(proc, waitMs = 3000) {
  if (!proc || proc.exitCode !== null) return;
  try { proc.kill('SIGINT'); } catch {}
  const deadline = Date.now() + waitMs;
  while (proc.exitCode === null && Date.now() < deadline) await sleep(100);
  if (proc.exitCode === null) {
    try { proc.kill('SIGTERM'); } catch {}
    await sleep(400);
  }
}

async function recordDesktopFeature(feature, mediaDir, planDir) {
  const cap = feature.capture || {};
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `acc-desktop-${feature.id}-`));
  const outMp4 = path.join(mediaDir, `${feature.id}.mp4`);
  const outPng = path.join(mediaDir, `${feature.id}.png`);
  const platform = process.platform;

  try {
    let recorder = null;
    let rawVideo = path.join(tmpDir, 'raw.mp4');
    const macRegion = cap.region || (platform === 'darwin' ? getMacWindowRegion(cap.windowApp) : null);

    if (platform === 'darwin') {
      rawVideo = path.join(tmpDir, 'raw.mov');
      const scArgs = ['-v', '-x'];
      if (macRegion) scArgs.push('-R', macRegion);
      scArgs.push(rawVideo);
      recorder = spawn('screencapture', scArgs, { stdio: 'ignore' });
    } else if (platform === 'linux') {
      const display = process.env.DISPLAY || ':0.0';
      const ffArgs = ['-y', '-loglevel', 'error', '-f', 'x11grab', '-framerate', '20'];
      if (cap.region) {
        const [x, y, w, h] = cap.region.split(',').map((s) => s.trim());
        ffArgs.push('-video_size', `${w}x${h}`, '-i', `${display}+${x},${y}`);
      } else {
        ffArgs.push('-i', display);
      }
      ffArgs.push(rawVideo);
      recorder = spawn('ffmpeg', ffArgs, { stdio: 'ignore' });
    } else if (platform === 'win32') {
      const inputTarget = cap.windowTitle ? `title=${cap.windowTitle}` : 'desktop';
      recorder = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'gdigrab', '-framerate', '20', '-i', inputTarget, rawVideo], { stdio: 'ignore' });
    } else {
      throw new Error(`Unsupported desktop OS: ${platform}`);
    }

    await sleep(450);
    const runResult = cap.driverCommand ? runShell(cap.driverCommand, cap.cwd || path.dirname(planDir)) : { cmd: '', exitCode: 0, stdout: '', stderr: '' };
    await sleep(cap.settleMs ?? 800);

    if (platform === 'darwin') {
      const shotArgs = ['-x'];
      if (macRegion) shotArgs.push('-R', macRegion);
      shotArgs.push(outPng);
      spawnSync('screencapture', shotArgs, { stdio: 'ignore' });
    }

    await stopGracefully(recorder, 4000);
    if (!existsSync(rawVideo)) throw new Error('Desktop screen recording file was not created (check OS Screen Recording permissions).');

    transcodeToWebMp4(rawVideo, outMp4);
    if (!existsSync(outPng)) extractLastFramePng(outMp4, outPng);

    const passed = runResult.exitCode === 0;
    return {
      id: feature.id,
      surface: 'desktop',
      recordedAt: new Date().toISOString(),
      videoPath: `media/${feature.id}.mp4`,
      screenshotPath: `media/${feature.id}.png`,
      durationSec: getDurationSec(outMp4),
      autoCheck: {
        passed,
        summary: passed ? '桌面驱动脚本执行通过' : `桌面驱动退出码 ${runResult.exitCode}`,
        details: cap.driverCommand ? [{ passed, message: `执行 ${cap.driverCommand} (exit=${runResult.exitCode})` }] : [],
      },
      terminalOutput: [runResult.stdout, runResult.stderr].filter(Boolean).join('\n').trim(),
      captureNotes: macRegion ? `macOS 区域录屏 (${macRegion})` : `${platform} 桌面录屏`,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function recordMobileIosFeature(feature, mediaDir, planDir) {
  const cap = feature.capture || {};
  const device = cap.device || 'booted';
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `acc-ios-${feature.id}-`));
  const rawMp4 = path.join(tmpDir, 'raw.mp4');
  const outMp4 = path.join(mediaDir, `${feature.id}.mp4`);
  const outPng = path.join(mediaDir, `${feature.id}.png`);

  try {
    const recorder = spawn('xcrun', ['simctl', 'io', device, 'recordVideo', '--codec=h264', '--force', rawMp4], { stdio: 'ignore' });
    await sleep(500);
    const runResult = cap.driverCommand ? runShell(cap.driverCommand, cap.cwd || path.dirname(planDir)) : { cmd: '', exitCode: 0, stdout: '', stderr: '' };
    await sleep(cap.settleMs ?? 800);
    execFileSync('xcrun', ['simctl', 'io', device, 'screenshot', outPng], { stdio: 'ignore' });
    await stopGracefully(recorder, 4000);
    transcodeToWebMp4(rawMp4, outMp4);

    const passed = runResult.exitCode === 0;
    return {
      id: feature.id,
      surface: 'mobile-ios',
      recordedAt: new Date().toISOString(),
      videoPath: `media/${feature.id}.mp4`,
      screenshotPath: `media/${feature.id}.png`,
      durationSec: getDurationSec(outMp4),
      autoCheck: {
        passed,
        summary: passed ? 'iOS 模拟器驱动执行通过' : `驱动退出码 ${runResult.exitCode}`,
        details: cap.driverCommand ? [{ passed, message: `执行 ${cap.driverCommand} (exit=${runResult.exitCode})` }] : [],
      },
      terminalOutput: [runResult.stdout, runResult.stderr].filter(Boolean).join('\n').trim(),
      captureNotes: `iOS Simulator (${device})`,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function recordMobileAndroidFeature(feature, mediaDir, planDir) {
  const cap = feature.capture || {};
  const adbPrefix = cap.serial ? ['-s', cap.serial] : [];
  const remotePath = `/sdcard/acceptance_${feature.id}.mp4`;
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `acc-android-${feature.id}-`));
  const rawMp4 = path.join(tmpDir, 'raw.mp4');
  const outMp4 = path.join(mediaDir, `${feature.id}.mp4`);
  const outPng = path.join(mediaDir, `${feature.id}.png`);

  try {
    const recorder = spawn('adb', [...adbPrefix, 'shell', 'screenrecord', '--time-limit', '180', remotePath], { stdio: 'ignore' });
    await sleep(600);
    const runResult = cap.driverCommand ? runShell(cap.driverCommand, cap.cwd || path.dirname(planDir)) : { cmd: '', exitCode: 0, stdout: '', stderr: '' };
    await sleep(cap.settleMs ?? 800);
    const pngBuf = execFileSync('adb', [...adbPrefix, 'exec-out', 'screencap', '-p']);
    await fs.writeFile(outPng, pngBuf);

    spawnSync('adb', [...adbPrefix, 'shell', 'pkill', '-2', 'screenrecord'], { stdio: 'ignore' });
    await stopGracefully(recorder, 3000);
    await sleep(900);
    execFileSync('adb', [...adbPrefix, 'pull', remotePath, rawMp4], { stdio: 'ignore' });
    spawnSync('adb', [...adbPrefix, 'shell', 'rm', '-f', remotePath], { stdio: 'ignore' });
    transcodeToWebMp4(rawMp4, outMp4);

    const passed = runResult.exitCode === 0;
    return {
      id: feature.id,
      surface: 'mobile-android',
      recordedAt: new Date().toISOString(),
      videoPath: `media/${feature.id}.mp4`,
      screenshotPath: `media/${feature.id}.png`,
      durationSec: getDurationSec(outMp4),
      autoCheck: {
        passed,
        summary: passed ? 'Android 驱动执行通过' : `驱动退出码 ${runResult.exitCode}`,
        details: cap.driverCommand ? [{ passed, message: `执行 ${cap.driverCommand} (exit=${runResult.exitCode})` }] : [],
      },
      terminalOutput: [runResult.stdout, runResult.stderr].filter(Boolean).join('\n').trim(),
      captureNotes: `Android ADB${cap.serial ? ` (${cap.serial})` : ''}`,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function buildTerminalHtml(feature, blocks, upToBlockIdx, showOutputCount) {
  const rendered = [];
  for (let i = 0; i <= upToBlockIdx; i += 1) {
    const b = blocks[i];
    const isCurrent = i === upToBlockIdx;
    const outLines = b.outputLines.slice(0, isCurrent ? showOutputCount : b.outputLines.length);
    const badge =
      !isCurrent || showOutputCount >= b.outputLines.length
        ? `<span class="badge ${b.passed ? 'ok' : 'err'}">exit ${b.exitCode} · ${b.durationMs}ms</span>`
        : `<span class="badge run">running...</span>`;
    rendered.push(`<div class="cmd-block"><div class="cmd-line"><span class="prompt">$</span> <span class="cmd-text">${escapeHtml(b.cmd)}</span> ${badge}</div>${outLines.length ? `<pre class="out">${escapeHtml(outLines.join('\n'))}</pre>` : ''}</div>`);
  }
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><style>
  *{box-sizing:border-box}body{margin:0;background:#0d1117;color:#e6edf3;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"PingFang SC",monospace;padding:24px}
  .win{border:1px solid #30363d;border-radius:14px;overflow:hidden;background:#161b22;box-shadow:0 20px 50px rgba(0,0,0,.45);min-height:670px;display:flex;flex-direction:column}
  .bar{background:#21262d;padding:12px 16px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #30363d}
  .dots{display:flex;gap:8px}.dot{width:12px;height:12px;border-radius:50%}.title{font-size:13px;color:#c9d1d9;font-weight:600}
  .body{padding:18px 20px;font-size:13.5px;line-height:1.55;flex:1}.cmd-block{margin-bottom:16px}
  .cmd-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}.prompt{color:#58a6ff;font-weight:700}.cmd-text{color:#f0f6fc;font-weight:600}
  .badge{font-size:11px;padding:2px 7px;border-radius:999px;font-weight:700}
  .badge.ok{background:rgba(46,160,67,.2);color:#3fb950;border:1px solid rgba(63,185,80,.4)}
  .badge.err{background:rgba(248,81,73,.2);color:#f85149;border:1px solid rgba(248,81,73,.4)}
  .badge.run{background:rgba(210,153,34,.2);color:#d29922;border:1px solid rgba(210,153,34,.4)}
  .out{margin:0;padding:10px 12px;background:#0d1117;border:1px solid #30363d;border-radius:8px;color:#b1bac4;white-space:pre-wrap;word-break:break-word;font-size:12.5px;max-height:440px;overflow:hidden}
  </style></head><body><div class="win"><div class="bar"><div class="dots"><span class="dot" style="background:#ff5f56"></span><span class="dot" style="background:#ffbd2e"></span><span class="dot" style="background:#27c93f"></span></div><div class="title">${escapeHtml(feature.id)} · ${escapeHtml(feature.title)} (${escapeHtml(feature.surface || 'cli')})</div><div style="width:52px"></div></div><div class="body">${rendered.join('')}</div></div></body></html>`;
}

async function renderTerminalFramesWithChrome(chromeBin, feature, blocks, tmpDir, outPng, outMp4) {
  const frameSpecs = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const totalLines = blocks[i].outputLines.length;
    frameSpecs.push({ blockIdx: i, lines: 0, dur: 0.65 });
    if (totalLines > 0) {
      const steps = Math.min(4, totalLines);
      for (let s = 1; s <= steps; s += 1) {
        frameSpecs.push({ blockIdx: i, lines: Math.ceil((totalLines * s) / steps), dur: s === steps ? 1.1 : 0.45 });
      }
    }
  }

  const concatLines = [];
  let totalDur = 0;
  let lastPng = '';
  for (let idx = 0; idx < frameSpecs.length; idx += 1) {
    const spec = frameSpecs[idx];
    const htmlPath = path.join(tmpDir, `term_${idx}.html`);
    const pngPath = path.join(tmpDir, `term_${idx}.png`);
    await fs.writeFile(htmlPath, buildTerminalHtml(feature, blocks, spec.blockIdx, spec.lines), 'utf-8');
    execFileSync(chromeBin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=1200,740', `--screenshot=${pngPath}`, `file://${htmlPath}`], { stdio: 'ignore' });
    lastPng = pngPath;
    totalDur += spec.dur;
    concatLines.push(`file '${pngPath.replace(/'/g, "'\\''")}'`, `duration ${spec.dur.toFixed(2)}`);
  }

  concatLines.push(`file '${lastPng.replace(/'/g, "'\\''")}'`);
  const listPath = path.join(tmpDir, 'frames.txt');
  await fs.writeFile(listPath, concatLines.join('\n') + '\n', 'utf-8');
  await fs.copyFile(lastPng, outPng);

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

async function recordCliApiFeature(feature, mediaDir, planDir, chromeBin) {
  const cap = feature.capture || {};
  const commands = cap.commands || [];
  if (!commands.length) throw new Error(`Feature ${feature.id} (${feature.surface}) is missing capture.commands`);

  const cwd = cap.cwd || path.dirname(planDir);
  const blocks = [];
  const details = [];
  const transcript = [];
  let allPassed = true;

  for (const c of commands) {
    const res = runShell(c.cmd, c.cwd || cwd);
    const combined = [res.stdout, res.stderr].filter(Boolean).join('\n').trim();
    const expectCode = c.expectExitCode ?? 0;
    let passed = res.exitCode === expectCode;
    if (passed && c.expectContains) passed = combined.includes(c.expectContains);
    if (!passed) allPassed = false;
    details.push({ passed, message: `${c.label || c.cmd}（exit=${res.exitCode}${c.expectContains ? `, 期望包含 "${c.expectContains}"` : ''}）` });
    transcript.push(`$ ${c.cmd}\n${combined}\n[exit=${res.exitCode}, ${res.durationMs}ms]`);
    blocks.push({ ...res, passed, outputLines: combined ? combined.split(/\r?\n/).slice(0, 28) : ['(no output)'] });
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `acc-cli-${feature.id}-`));
  const outMp4 = path.join(mediaDir, `${feature.id}.mp4`);
  const outPng = path.join(mediaDir, `${feature.id}.png`);
  try {
    if (!chromeBin) throw new Error('Chrome/Chromium binary required to render visual terminal replay video for CLI/API feature.');
    const durationSec = await renderTerminalFramesWithChrome(chromeBin, feature, blocks, tmpDir, outPng, outMp4);
    const passCount = details.filter((d) => d.passed).length;
    return {
      id: feature.id,
      surface: feature.surface || 'cli',
      recordedAt: new Date().toISOString(),
      videoPath: `media/${feature.id}.mp4`,
      screenshotPath: `media/${feature.id}.png`,
      durationSec,
      autoCheck: { passed: allPassed, summary: `${passCount}/${details.length} 命令断言通过`, details },
      terminalOutput: transcript.join('\n\n'),
      captureNotes: '真实终端执行 + 自动渲染回放录屏',
    };
  } finally {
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
  const mediaDir = path.join(args.out, 'media');
  await fs.mkdir(mediaDir, { recursive: true });

  const evidencePath = path.join(args.out, 'acceptance-evidence.json');
  const existing = await readJsonSafe(evidencePath, { project: plan.project || '', round: 0, generatedAt: '', updatedIds: [], items: {} });

  const nonWebSurfaces = new Set(['desktop', 'mobile-ios', 'mobile-android', 'cli', 'api']);
  const targets = (plan.features || []).filter((f) => nonWebSurfaces.has(f.surface) && (!args.only || args.only.has(f.id)));
  if (!targets.length) {
    console.log('No matching desktop/mobile/cli/api features to record.');
    return;
  }

  const nextRound = args.round || (existing.round ? existing.round + (args.only ? 1 : 0) : 1) || 1;
  const chromeBin = findChromeBinary(args.chrome);
  const updatedIds = [];

  for (const feature of targets) {
    process.stdout.write(`Recording [${feature.surface}] ${feature.id} (${feature.title})... `);
    let record;
    if (feature.surface === 'desktop') record = await recordDesktopFeature(feature, mediaDir, args.out);
    else if (feature.surface === 'mobile-ios') record = await recordMobileIosFeature(feature, mediaDir, args.out);
    else if (feature.surface === 'mobile-android') record = await recordMobileAndroidFeature(feature, mediaDir, args.out);
    else record = await recordCliApiFeature(feature, mediaDir, args.out, chromeBin);
    record.round = nextRound;
    existing.items[feature.id] = record;
    updatedIds.push(feature.id);
    console.log(`${record.autoCheck.passed ? 'PASS' : 'FAIL'} (${record.durationSec}s)`);
  }

  existing.project = plan.project || existing.project;
  existing.round = nextRound;
  existing.generatedAt = new Date().toISOString();
  existing.updatedIds = Array.from(new Set([...(existing.updatedIds || []), ...updatedIds]));

  await fs.writeFile(evidencePath, JSON.stringify(existing, null, 2) + '\n', 'utf-8');
  if (nextRound > 1) await archiveReverifiedFeedback(args.out, updatedIds, nextRound);
  console.log(`Saved evidence for ${updatedIds.length} non-web feature(s) to ${evidencePath} (round ${nextRound})`);
}

main().catch((err) => { console.error(err); process.exit(1); });
