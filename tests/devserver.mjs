// Yerel deneme sunucusu: siteyi (docs/) ve sohbet sunucusunu tek adreste çalıştırır.
// node tests/devserver.mjs [port] [--clock=ISO]   → http://localhost:8787
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hub, Room } from '../server/src/core.mjs';
import { api } from '../server/src/api.mjs';
import { findRoom } from '../server/src/config.mjs';
import { MemStore } from './mem.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs');
const port = +(process.argv.find((a) => /^\d+$/.test(a)) || 8787);
const clockArg = process.argv.find((a) => a.startsWith('--clock='));
const offset = clockArg ? Date.parse(clockArg.slice(8)) - Date.now() : 0;
const now = () => Date.now() + offset;

const hub = new Hub(new MemStore(), { now });
const rooms = new Map();
const room = (id) => { if (!rooms.has(id)) rooms.set(id, new Room(id, new MemStore(), { now, hub })); return rooms.get(id); };
const deps = { hub, room: (id, m, a) => room(id)[m](...a) };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:' + port);
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = await api(new Request(url, { method: req.method, headers: Object.assign({}, req.headers, { 'x-forwarded-for': req.socket.remoteAddress }), body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), deps, now());
  if (r) { res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return; }
  let f = path.join(root, decodeURIComponent(url.pathname));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

// --- çok küçük WebSocket sunucusu (yalnız metin çerçeveleri) ---
server.on('upgrade', (req, sock) => {
  const url = new URL(req.url, 'http://localhost');
  const m = url.pathname.match(/^\/ws\/([a-z0-9-]{2,20})$/);
  if (!m || !findRoom(m[1])) { sock.destroy(); return; }
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  let open = true;
  const frame = (op, data) => {
    const p = Buffer.from(data); let h;
    if (p.length < 126) h = Buffer.from([0x80 | op, p.length]);
    else if (p.length < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(p.length, 2); }
    else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(p.length), 2); }
    return Buffer.concat([h, p]);
  };
  const conn = {
    send: (s) => { if (open) sock.write(frame(1, s)); },
    close: () => { if (open) { open = false; sock.end(frame(8, Buffer.from([0x03, 0xe8]))); } }
  };
  const r = room(m[1]);
  let buf = Buffer.alloc(0);
  sock.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      const op = buf[0] & 15; let len = buf[1] & 127, o = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); o = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); o = 10; }
      const masked = buf[1] & 128; const mask = masked ? buf.subarray(o, o + 4) : null; if (masked) o += 4;
      if (buf.length < o + len) return;
      const p = Buffer.from(buf.subarray(o, o + len)); buf = buf.subarray(o + len);
      if (mask) for (let i = 0; i < p.length; i++) p[i] ^= mask[i % 4];
      if (op === 8) { conn.close(); r.leave(conn); return; }
      if (op === 9) { sock.write(frame(10, p)); continue; }
      if (op === 1) r.message(conn, p.toString('utf8'));
    }
  });
  sock.on('close', () => { open = false; r.leave(conn); });
  sock.on('error', () => { open = false; r.leave(conn); });
  r.join(conn, url.searchParams.get('token'));
});

server.listen(port, () => console.log('Owl Post Club yerel: http://localhost:' + port + (offset ? '  (saat: ' + new Date(now()).toISOString() + ')' : '')));
