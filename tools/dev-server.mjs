#!/usr/bin/env node
/**
 * Zero-dependency dev server for the Itera landing.
 *
 *   npm run dev            → http://localhost:4173
 *   PORT=5000 npm run dev
 *
 * Serves the static site and mounts the serverless functions from ./api,
 * so the lead form and the URL scanner work locally exactly as on Vercel.
 *
 * Leads are printed to the console. Set TELEGRAM_BOT_TOKEN and
 * TELEGRAM_CHAT_ID to forward them to a real Telegram chat.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = resolve(process.cwd());
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

const readBody = (req) => new Promise((resolveBody, rejectBody) => {
  let raw = '';
  req.on('data', (chunk) => {
    raw += chunk;
    if (raw.length > 200_000) {
      rejectBody(new Error('Payload too large'));
      req.destroy();
    }
  });
  req.on('end', () => resolveBody(raw));
  req.on('error', rejectBody);
});

const makeRes = (res) => {
  const send = (status, payload, type = 'application/json; charset=utf-8') => {
    res.writeHead(status, { 'Content-Type': type });
    res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
  };
  return {
    raw: res,
    status(code) {
      return {
        json: (payload) => send(code, payload),
        end: () => { res.writeHead(code); res.end(); }
      };
    },
    setHeader: (key, value) => res.setHeader(key, value),
    json: (payload) => send(200, payload)
  };
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  /* ---- serverless routes ---- */
  if (pathname.startsWith('/api/')) {
    const name = pathname.replace(/^\/api\//, '').replace(/\.(js|mjs|ts)$/, '');

    // Local demo mode: collect the lead in the console so the whole flow can
    // be reviewed without Telegram credentials.
    const configured = process.env.TELEGRAM_BOT_TOKEN || process.env.LEAD_WEBHOOK_URL;
    if (name === 'lead' && req.method === 'POST' && !configured) {
      const raw = await readBody(req);
      let payload = {};
      try { payload = JSON.parse(raw); } catch { /* keep empty */ }
      console.log('\n  ── New lead (demo mode) ──');
      console.log(`  ${payload.name} · ${payload.contact} · ${payload.site} · ${payload.task}`);
      (payload.context || []).forEach((item) => console.log(`  • ${item}`));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, demo: true }));
      return;
    }

    try {
      const mod = require(join(ROOT, 'api', `${name}.js`));
      const handler = mod.default || mod;
      if (typeof handler !== 'function') throw new Error('no handler');
      req.query = Object.fromEntries(url.searchParams.entries());
      const raw = req.method === 'POST' ? await readBody(req) : '';
      if (raw) {
        try { req.body = JSON.parse(raw); } catch { req.body = raw; }
      }
      await handler(req, makeRes(res));
      console.log(`  ↳ ${req.method} /api/${name} handled`);
      return;
    } catch (error) {
      console.error(`  ✕ /api/${name}:`, error.message);
      // Keep the demo pleasant: acknowledge the lead locally so the success
      // screen can be reviewed without credentials.
      if (name === 'lead' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, demo: true }));
        return;
      }
      res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Endpoint unavailable' }));
      return;
    }
  }

  /* ---- static files ---- */
  const relative = normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = join(ROOT, relative);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  try {
    const info = await stat(filePath);
    if (info.isDirectory()) filePath = join(filePath, 'index.html');
    const data = await readFile(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  } catch {
    try {
      const data = await readFile(join(ROOT, '404.html'));
      res.writeHead(404, { 'Content-Type': MIME['.html'] });
      res.end(data);
    } catch {
      res.writeHead(404, { 'Content-Type': MIME['.txt'] });
      res.end('Not found');
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Itera dev server → http://localhost:${PORT}`);
  console.log(`  Static root: ${ROOT}`);
  console.log('  API: /api/lead, /api/pagespeed\n');
});
