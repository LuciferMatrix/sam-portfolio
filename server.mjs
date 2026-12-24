import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const DISCORD_USER_ID = process.env.DISCORD_USER_ID || '1370961679206318094';
const LANYARD_URL = `https://api.lanyard.rest/v1/users/${DISCORD_USER_ID}`;
const JAPI_URL = `https://japi.rest/discord/v1/user/${DISCORD_USER_ID}`;
const FALLBACK_PRESENCE_PATH = path.join(__dirname, 'presence.json');

let cachedJapi = null;
let cachedJapiAt = 0;
const JAPI_CACHE_MS = 60_000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

function japiToLanyard(json) {
  const u = json?.data;
  if (!u?.id) return null;
  const hasPresence = Boolean(json?.presence && typeof json.presence === 'object' && json.presence.status);
  const presenceStatus = hasPresence ? json.presence.status : 'offline';
  const activities =
    json?.presence && Array.isArray(json.presence.activities)
      ? json.presence.activities
      : [];

  return {
    success: true,
    data: {
      discord_status: presenceStatus,
      presence_available: hasPresence,
      discord_user: {
        id: u.id,
        username: u.username,
        global_name: u.global_name ?? u.username,
        avatar: u.avatar ?? null,
        discriminator: u.discriminator ?? '0',
        public_flags: u.public_flags ?? 0,
        avatar_decoration_data: u.avatar_decoration_data ?? null,
        clan: u.clan ?? null,
        primary_guild: u.primary_guild ?? null,
      },
      activities,
      spotify: null,
    },
  };
}

async function handlePresence(res) {
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });

  // 1. Live presence via Lanyard (works once the user is in the Lanyard Discord server).
  try {
    const upstream = await fetch(LANYARD_URL, {
      signal: AbortSignal.timeout(3000),
      headers: { Accept: 'application/json' },
    });
    if (upstream.ok) {
      const data = await upstream.json();
      if (data?.success && data?.data?.discord_user) {
        res.end(JSON.stringify(data));
        return;
      }
    }
  } catch {
    // Fall through to japi.rest profile lookup.
  }

  // 2. Public Discord profile via japi.rest (cached 60s).
  if (cachedJapi && Date.now() - cachedJapiAt < JAPI_CACHE_MS) {
    res.end(cachedJapi);
    return;
  }

  try {
    const japiRes = await fetch(JAPI_URL, {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: 'application/json' },
    });
    if (japiRes.ok) {
      const converted = japiToLanyard(await japiRes.json());
      if (converted) {
        cachedJapi = JSON.stringify(converted);
        cachedJapiAt = Date.now();
        res.end(cachedJapi);
        return;
      }
    }
  } catch {
    // Fall through to local snapshot.
  }

  // 3. Offline snapshot fallback.
  try {
    const fallback = fs.readFileSync(FALLBACK_PRESENCE_PATH, 'utf8');
    res.end(fallback);
  } catch {
    res.end(JSON.stringify({ success: false, data: null }));
  }
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`);

  if (reqUrl.pathname === '/presence') {
    handlePresence(res);
    return;
  }

  let relPath = decodeURIComponent(reqUrl.pathname);
  if (relPath === '/') relPath = '/index.html';

  const filePath = path.resolve(__dirname, `.${relPath}`);
  if (!filePath.startsWith(__dirname + path.sep) && filePath !== path.join(__dirname, 'index.html')) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const headers = { 'Content-Type': contentType };
    if (ext === '.html' || ext === '.css' || ext === '.js' || ext === '.mjs') {
      headers['Cache-Control'] = 'no-cache';
    }
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Serving exact copy at http://${HOST}:${PORT} (Discord ID: ${DISCORD_USER_ID})`);
});
