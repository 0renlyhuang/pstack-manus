#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_PATH = path.resolve(__dirname, '../templates/board.html');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

function parseArgs(argv) {
  const args = { dir: '', port: 4321, host: '127.0.0.1', buildOnly: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--dir' && argv[i + 1]) args.dir = path.resolve(argv[++i]);
    else if (token === '--port' && argv[i + 1]) args.port = Number.parseInt(argv[++i], 10);
    else if (token === '--host' && argv[i + 1]) args.host = argv[++i];
    else if (token === '--build-only') args.buildOnly = true;
  }
  if (!args.dir) {
    console.error('Usage: node acceptance_server.mjs --dir <acceptance-dir> [--port 4321] [--build-only]');
    process.exit(1);
  }
  return args;
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function writeAtomic(filePath, content) {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, content, 'utf-8');
  await fs.rename(tmpPath, filePath);
}

function statusLabel(st) {
  if (st === 'pass') return '符合预期';
  if (st === 'fail') return '不符合预期';
  if (st === 'adjust') return '需调整';
  return '待验收';
}

function renderFeedbackMarkdown(plan, feedback) {
  const features = plan.features || [];
  const items = feedback.items || {};
  const summary = { total: features.length, pass: 0, fail: 0, adjust: 0, pending: 0 };
  for (const f of features) {
    const st = (items[f.id] && items[f.id].status) || 'pending';
    if (summary[st] !== undefined) summary[st] += 1;
    else summary.pending += 1;
  }

  const lines = [
    `# ${plan.project || '项目'} 第 ${feedback.round || 1} 轮功能验收反馈`,
    '',
    `- 统计：共 ${summary.total} 项 | 符合预期 ${summary.pass} | 不符合预期 ${summary.fail} | 需调整 ${summary.adjust} | 待验收 ${summary.pending}`,
    `- 更新时间：${feedback.updatedAt || new Date().toISOString()}`,
    '',
    '## 不符合预期 / 需调整清单',
    '',
  ];

  const issues = features.filter((f) => {
    const st = (items[f.id] && items[f.id].status) || 'pending';
    return st === 'fail' || st === 'adjust';
  });

  if (!issues.length) {
    lines.push('暂无不符合预期或需调整的功能点。');
  } else {
    for (const f of issues) {
      const fb = items[f.id] || {};
      const note = (fb.comment || '未填写具体说明').trim();
      lines.push(`- **[${f.id}] ${f.title}**（${statusLabel(fb.status)}）：${note}`);
    }
  }

  lines.push('', '## 全量验收表', '', '| ID | 功能点 | 端类型 | 结论 | 备注 |', '| --- | --- | --- | --- | --- |');
  for (const f of features) {
    const fb = items[f.id] || { status: 'pending', comment: '' };
    const note = (fb.comment || '').replace(/\r?\n+/g, ' ').replace(/\|/g, '\\|');
    lines.push(`| ${f.id} | ${f.title} | ${f.surface || '-'} | ${statusLabel(fb.status)} | ${note} |`);
  }
  lines.push('');
  return lines.join('\n');
}

async function loadState(dir) {
  const plan = await readJsonSafe(path.join(dir, 'acceptance-plan.json'), {
    project: path.basename(path.dirname(dir)),
    summary: '',
    features: [],
  });
  const evidence = await readJsonSafe(path.join(dir, 'acceptance-evidence.json'), {
    project: plan.project || '',
    round: 1,
    updatedIds: [],
    items: {},
  });
  const feedbackPath = path.join(dir, 'acceptance-feedback.json');
  const feedback = await readJsonSafe(feedbackPath, {
    project: plan.project || '',
    round: evidence.round || 1,
    updatedAt: '',
    summary: { total: (plan.features || []).length, pass: 0, fail: 0, adjust: 0, pending: (plan.features || []).length },
    items: {},
  });
  return { plan, evidence, feedback, feedbackPath };
}

async function buildHtml(dir) {
  const template = await fs.readFile(TEMPLATE_PATH, 'utf-8');
  const state = await loadState(dir);
  const serialized = JSON.stringify(state).replace(/</g, '\\u003c');
  const html = template.replace('/*__INITIAL_DATA__*/ null', serialized);
  await writeAtomic(path.join(dir, 'acceptance-report.html'), html);
  return { html, state };
}

function safeResolve(rootDir, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const candidate = path.resolve(rootDir, `.${decoded}`);
  if (!candidate.startsWith(`${rootDir}${path.sep}`) && candidate !== rootDir) {
    return null;
  }
  return candidate;
}

async function serveFileWithRange(req, res, filePath) {
  let stat;
  try {
    stat = await fs.stat(filePath);
    if (!stat.isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
  } catch {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Number.parseInt(match[2], 10) : stat.size - 1;
    if (start >= stat.size || end >= stat.size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': stat.size,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(filePath).pipe(res);
}

async function readBody(req, maxBytes = 5 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf-8');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  await fs.mkdir(args.dir, { recursive: true });

  const { state } = await buildHtml(args.dir);
  if (args.buildOnly) {
    console.log(`Built ${path.join(args.dir, 'acceptance-report.html')}`);
    return;
  }

  const fbPath = path.join(args.dir, 'acceptance-feedback.json');
  try {
    await fs.access(fbPath);
  } catch {
    await writeAtomic(fbPath, JSON.stringify(state.feedback, null, 2) + '\n');
    await writeAtomic(path.join(args.dir, 'acceptance-feedback.md'), renderFeedbackMarkdown(state.plan, state.feedback));
  }

  const server = http.createServer(async (req, res) => {
    let urlObj;
    try {
      urlObj = new URL(req.url || '/', `http://${args.host}:${args.port}`);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }

    const { pathname } = urlObj;

    if (req.method === 'GET' && pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, dir: args.dir }));
      return;
    }

    if (req.method === 'GET' && pathname === '/api/state') {
      const latest = await loadState(args.dir);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(latest));
      return;
    }

    if (req.method === 'POST' && pathname === '/api/feedback') {
      try {
        const raw = await readBody(req);
        const payload = JSON.parse(raw);
        if (!payload || typeof payload !== 'object' || !payload.items || typeof payload.items !== 'object') {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid feedback payload' }));
          return;
        }
        const savedAt = new Date().toISOString();
        payload.updatedAt = savedAt;

        const plan = await readJsonSafe(path.join(args.dir, 'acceptance-plan.json'), { project: '', features: [] });
        await writeAtomic(fbPath, JSON.stringify(payload, null, 2) + '\n');
        await writeAtomic(path.join(args.dir, 'acceptance-feedback.md'), renderFeedbackMarkdown(plan, payload));
        await buildHtml(args.dir);

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, savedAt, feedbackPath: fbPath }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: String(err.message || err) }));
      }
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/' || pathname === '/index.html' || pathname === '/acceptance-report.html')) {
      const { html } = await buildHtml(args.dir);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(req.method === 'HEAD' ? undefined : html);
      return;
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      const target = safeResolve(args.dir, pathname);
      if (!target) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      await serveFileWithRange(req, res, target);
      return;
    }

    res.writeHead(405);
    res.end('Method Not Allowed');
  });

  server.listen(args.port, args.host, () => {
    const addr = server.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : args.port;
    console.log(`ACCEPTANCE_BOARD_URL=http://${args.host}:${actualPort}`);
    console.log(`ACCEPTANCE_FEEDBACK_PATH=${fbPath}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
