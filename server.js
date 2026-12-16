import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPLEX, BUILDINGS, TOUR } from './src/data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-cache',
  });
  res.end(body);
}

function sendFile(res, filePath, cacheControl) {
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const stream = fs.createReadStream(filePath);
  stream.on('open', () => {
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': cacheControl,
    });
  });
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Erro ao ler arquivo');
  });
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, service: 'camg-3d', uptime: Math.round(process.uptime()) });
  }

  if (pathname === '/api/overview') {
    return sendJson(res, 200, {
      complex: COMPLEX,
      buildings: Object.values(BUILDINGS),
      tour: TOUR,
      generatedAt: new Date().toISOString(),
    });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'Método não permitido' });
  }

  // arquivos estáticos do build Vite
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST, safePath);
  if (!filePath.startsWith(DIST)) return sendJson(res, 403, { error: 'Acesso negado' });

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    if (path.extname(pathname) && pathname !== '/') {
      return sendJson(res, 404, { error: 'Não encontrado' });
    }
    filePath = path.join(DIST, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    return sendJson(res, 503, { error: 'Build ausente: execute "npm run build"' });
  }

  const isAsset = pathname.startsWith('/assets/');
  return sendFile(res, filePath, isAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
});

server.listen(PORT, HOST, () => {
  console.log(`Cidade Administrativa 3D disponível em http://${HOST}:${PORT}`);
});
