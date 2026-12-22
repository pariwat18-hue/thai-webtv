const express = require('express');
const http = require('http');
const os = require('os');
const path = require('path');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { StreamManager } = require('./src/streamManager');

const PORT = Number(process.env.PORT) || 3000;
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const streamManager = new StreamManager();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Serve hls.js locally so there's no external CDN dependency
app.get('/vendor/hls.min.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules', 'hls.js', 'dist', 'hls.min.js'));
});

app.get('/remote', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'remote.html'));
});

function getLanIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function isBlockedHost(hostname) {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local')
  ) {
    return true;
  }
  // Block private IPv4 ranges (10.x, 172.16-31.x, 192.168.x, 169.254.x)
  const ipv4 = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

app.get('/api/server-info', (req, res) => {
  const lanIp = getLanIp();
  const hostHeader = req.headers.host || '';
  const isLocalhost = hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1');
  const remoteBaseUrl = isLocalhost
    ? `http://${lanIp}:${PORT}`
    : `${req.protocol}://${hostHeader}`;

  res.json({
    port: PORT,
    lanIp,
    remoteBaseUrl
  });
});

app.get('/api/qr', async (req, res) => {
  const text = String(req.query.text || '').trim();
  if (!text) {
    return res.status(400).json({ error: 'Missing text parameter' });
  }
  try {
    const dataUrl = await QRCode.toDataURL(text, {
      width: 280,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' }
    });
    res.json({ dataUrl });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/channels', (_req, res) => {
  res.json({
    channels: streamManager.getChannels(),
    lastSyncAt: streamManager.lastSyncAt,
    syncError: streamManager.syncError
  });
});

app.post('/api/sync', async (_req, res) => {
  await streamManager.sync();
  await streamManager.checkQuickHealth(18);
  res.json({
    channels: streamManager.getChannels(),
    lastSyncAt: streamManager.lastSyncAt,
    syncError: streamManager.syncError
  });
});

app.get('/api/youtube-live', async (req, res) => {
  const handle = String(req.query.handle || '').trim();
  if (!handle) {
    return res.status(400).json({ error: 'Missing handle' });
  }
  const result = await streamManager.resolveYouTubeLive(handle);
  res.json(result);
});

app.get('/api/youtube-search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const thq = String(req.query.thq || '').trim();
  const liveOnly = req.query.live === '1';
  if (!q && !thq) {
    return res.status(400).json({ error: 'Missing query parameter q' });
  }
  const results = await streamManager.searchYouTube(q, liveOnly, thq);
  res.json({ results });
});

// Safe CORS & HLS playlist-rewriting proxy
app.get('/api/proxy', async (req, res) => {
  const targetUrl = String(req.query.url || '').trim();
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return res.status(400).send('Invalid URL');
  }

  if (!['http:', 'https:'].includes(parsed.protocol) || isBlockedHost(parsed.hostname)) {
    return res.status(403).send('Forbidden target');
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const upstream = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Referer: parsed.origin
      }
    });
    clearTimeout(timer);

    if (!upstream.ok) {
      return res.status(upstream.status).send(`Upstream error ${upstream.status}`);
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.setHeader('Access-Control-Allow-Origin', '*');

    const isM3u8 =
      contentType.includes('mpegurl') ||
      parsed.pathname.toLowerCase().endsWith('.m3u8');

    if (isM3u8) {
      const playlistText = await upstream.text();
      const baseUrl = upstream.url || parsed.toString();
      const rewritten = playlistText
        .split(/\r?\n/)
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            // Rewrite URI="..." inside EXT-X-KEY or EXT-X-MEDIA
            return trimmed.replace(/URI="([^"]+)"/g, (_m, uri) => {
              try {
                const abs = new URL(uri, baseUrl).toString();
                return `URI="/api/proxy?url=${encodeURIComponent(abs)}"`;
              } catch {
                return `URI="${uri}"`;
              }
            });
          }
          try {
            const abs = new URL(trimmed, baseUrl).toString();
            return `/api/proxy?url=${encodeURIComponent(abs)}`;
          } catch {
            return line;
          }
        })
        .join('\n');

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      return res.send(rewritten);
    }

    res.setHeader('Content-Type', contentType);
    const arrayBuffer = await upstream.arrayBuffer();
    return res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    return res.status(502).send(`Proxy error: ${err.message}`);
  }
});

// WebSocket rooms for TV <-> Mobile QR Remote Control
const rooms = new Map();

function getOrCreateRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, {
      tv: null,
      remotes: new Set(),
      state: {
        currentChannelId: null,
        volume: 80,
        muted: false
      }
    });
  }
  return rooms.get(roomId);
}

function sendJson(ws, data) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(data));
  }
}

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const role = url.searchParams.get('role') === 'remote' ? 'remote' : 'tv';
  const roomId = (url.searchParams.get('room') || 'default').slice(0, 32);
  const room = getOrCreateRoom(roomId);

  if (role === 'tv') {
    room.tv = ws;
    sendJson(ws, { type: 'remoteCount', count: room.remotes.size });
  } else {
    room.remotes.add(ws);
    sendJson(ws, { type: 'state', payload: room.state });
    sendJson(room.tv, { type: 'remoteCount', count: room.remotes.size });
  }

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (role === 'tv' && msg.type === 'state') {
      room.state = { ...room.state, ...(msg.payload || {}) };
      for (const remote of room.remotes) {
        sendJson(remote, { type: 'state', payload: room.state });
      }
    } else if (role === 'remote' && msg.type === 'command') {
      sendJson(room.tv, msg);
    }
  });

  ws.on('close', () => {
    if (role === 'tv') {
      if (room.tv === ws) room.tv = null;
    } else {
      room.remotes.delete(ws);
      sendJson(room.tv, { type: 'remoteCount', count: room.remotes.size });
    }
    if (!room.tv && room.remotes.size === 0) {
      rooms.delete(roomId);
    }
  });
});

async function start() {
  // Initial sync & background health check
  await streamManager.sync();
  streamManager.checkQuickHealth(18).catch(() => {});

  // Auto-refresh playlist every 30 minutes
  setInterval(() => {
    streamManager.sync().then(() => streamManager.checkQuickHealth(18)).catch(() => {});
  }, 30 * 60 * 1000);

  server.listen(PORT, '0.0.0.0', () => {
    const lanIp = getLanIp();
    console.log(`Thai WebTV running at:`);
    console.log(`  Local:   http://localhost:${PORT}`);
    console.log(`  Network: http://${lanIp}:${PORT}`);
  });
}

start();
