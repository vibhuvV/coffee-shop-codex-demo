import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contactFields, validateContactField } from './public/contact-validation.mjs';

const publicDirectory = fileURLToPath(new URL('./public', import.meta.url));
const dataDirectory = resolve(process.env.CONTACT_DATA_DIR || fileURLToPath(new URL('./data', import.meta.url)));
const port = Number(process.env.PORT || 3000);
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

if (dataDirectory === publicDirectory || dataDirectory.startsWith(publicDirectory + sep)) {
  throw new Error('CONTACT_DATA_DIR must be outside the public directory.');
}

function json(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

async function receiveContact(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return json(response, 405, { error: 'Method not allowed' });
  }
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json(response, 415, { error: 'Expected a JSON request' });
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 32768) {
      response.setHeader('Connection', 'close');
      return json(response, 413, { error: 'Message is too large' });
    }
    chunks.push(chunk);
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return json(response, 400, { error: 'Invalid JSON' });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return json(response, 400, { error: 'Invalid message' });
  }
  const errors = Object.fromEntries(contactFields.flatMap(field => {
    const message = validateContactField(field, payload[field]);
    return message ? [[field, message]] : [];
  }));
  if (Object.keys(errors).length) return json(response, 422, { errors });
  if (!payload.website) {
    const fields = Object.fromEntries(contactFields.map(field => [field, payload[field].trim()]));
    await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
    await appendFile(resolve(dataDirectory, 'messages.jsonl'), JSON.stringify({
      ...fields,
      receivedAt: new Date().toISOString()
    }) + '\n', { encoding: 'utf8', mode: 0o600, flush: true });
  }
  return json(response, 201, { received: true });
}

async function servePage(request, response, pathname) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    return json(response, 405, { error: 'Method not allowed' });
  }
  const relativePath = pathname === '/' ? '/index.html' : pathname;
  const file = resolve(publicDirectory, '.' + relativePath);
  const mimeType = mimeTypes[extname(file)];
  if (!file.startsWith(publicDirectory + sep) || !mimeType) return json(response, 404, { error: 'Not found' });
  const info = await stat(file).catch(error => {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  });
  if (!info?.isFile()) return json(response, 404, { error: 'Not found' });
  response.writeHead(200, {
    'Content-Type': mimeType,
    'Content-Length': info.size,
    'Cache-Control': relativePath.startsWith('/assets/') ? 'public, max-age=604800' : 'no-cache'
  });
  if (request.method === 'HEAD') return response.end();
  await pipeline(createReadStream(file), response);
}

const server = createServer({ requestTimeout: 15000 }, async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'");

  try {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname.includes('\0')) throw new Error('Invalid path');
    } catch {
      return json(response, 400, { error: 'Invalid URL' });
    }
    if (pathname === '/api/contact') return await receiveContact(request, response);
    return await servePage(request, response, pathname);
  } catch (error) {
    if (response.destroyed) return;
    console.error(error);
    if (response.headersSent) response.destroy();
    else json(response, 500, { error: 'Something went wrong' });
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log('North Ridge Roasters listening on port ' + port);
});
