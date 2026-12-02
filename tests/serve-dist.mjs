import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = '127.0.0.1';
const port = 9473;
const basePath = '/bopvolt/';
const distRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');

const mimeTypes = new Map([
  ['.avif', 'image/avif'],
  ['.css', 'text/css; charset=utf-8'],
  ['.gif', 'image/gif'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.wasm', 'application/wasm'],
  ['.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
  ['.xml', 'application/xml; charset=utf-8'],
]);

function isWithin(root, candidate) {
  return candidate === root || candidate.startsWith(`${root}${sep}`);
}

function sendText(request, response, status, body, headers = {}) {
  const content = Buffer.from(body);
  response.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': content.length,
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  response.end(request.method === 'HEAD' ? undefined : content);
}

function sendNotFound(request, response) {
  sendText(request, response, 404, 'Not found\n');
}

async function findFile(relativePath) {
  const candidate = resolve(distRoot, relativePath);
  if (!isWithin(distRoot, candidate)) return null;

  const realRoot = await realpath(distRoot);
  let filePath = await realpath(candidate);
  if (!isWithin(realRoot, filePath)) return null;

  let fileStats = await stat(filePath);
  if (fileStats.isDirectory()) {
    filePath = await realpath(resolve(filePath, 'index.html'));
    if (!isWithin(realRoot, filePath)) return null;
    fileStats = await stat(filePath);
  }

  return fileStats.isFile() ? { filePath, fileStats } : null;
}

async function handleRequest(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendText(request, response, 405, 'Method not allowed\n', { Allow: 'GET, HEAD' });
    return;
  }

  const url = new URL(request.url ?? '/', `http://${host}:${port}`);
  if (url.pathname === '/bopvolt') {
    response.writeHead(308, { Location: `${basePath}${url.search}` });
    response.end();
    return;
  }
  if (!url.pathname.startsWith(basePath)) {
    sendNotFound(request, response);
    return;
  }

  let relativePath;
  try {
    relativePath = decodeURIComponent(url.pathname.slice(basePath.length));
  } catch {
    sendText(request, response, 400, 'Malformed path\n');
    return;
  }

  if (
    relativePath.includes('\0') ||
    relativePath.includes('\\') ||
    relativePath.split('/').includes('..')
  ) {
    sendNotFound(request, response);
    return;
  }

  let file;
  try {
    file = await findFile(relativePath);
  } catch (error) {
    if (error && ['EACCES', 'ENOENT', 'ENOTDIR'].includes(error.code)) {
      sendNotFound(request, response);
      return;
    }
    throw error;
  }
  if (!file) {
    sendNotFound(request, response);
    return;
  }

  response.writeHead(200, {
    'Content-Type': mimeTypes.get(extname(file.filePath).toLowerCase()) ?? 'application/octet-stream',
    'Content-Length': file.fileStats.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }

  const stream = createReadStream(file.filePath);
  stream.on('error', () => response.destroy());
  stream.pipe(response);
}

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    console.error('Static server request failed:', error);
    if (response.headersSent) {
      response.destroy();
    } else {
      sendText(request, response, 500, 'Internal server error\n');
    }
  });
});

server.listen(port, host, () => {
  console.log(`Serving dist/ at http://${host}:${port}${basePath}`);
});
