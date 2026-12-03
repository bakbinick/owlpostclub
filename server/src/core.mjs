// Owl Post Club – sunucu mantığı. Cloudflare'den bağımsız yazıldı: worker.js bunu Durable Object'lere bağlar,
// tests/devserver.mjs ise aynı kodu bilgisayarda çalıştırır. Depolama: get/put/delete/list({prefix}) arayüzü.
import { cleanChat } from './filter.mjs';
import { HOUSES, BOOKS, roomList, findRoom, roomOpen } from './config.mjs';

export const ADMIN_HASH = '8f0266a94562ffc790b8e5622a6df343c238d0b333d7bd66803cb9970db313d8';
export const LIMITS = {
  msgLen: 400, minGapMs: 1200, burst: 5, burstMs: 10000,
  dayPoints: 20, regPerHour: 5, history: 150, reportsKept: 500
};

const enc = new TextEncoder();
export async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', enc.encode(String(s)));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export function randomId(n = 10) {
  const a = new Uint8Array(n); crypto.getRandomValues(a);
  return [...a].map((x) => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
}
const day = (now) => new Date(now).toISOString().slice(0, 10);

// Kullanıcı adı: 3–20 karakter, harf/rakam/_.- ; küfür içeremez
export function checkName(raw) {
  const n = String(raw || '').trim();
  if (!/^[A-Za-z0-9_.-]{3,20}$/.test(n)) return { ok: false, why: 'format' };
  if (cleanChat(n.replace(/[_.-]+/g, ' ')) !== n.replace(/[_.-]+/g, ' ')) return { ok: false, why: 'rude' };
  if (/^(admin|mod|moderator|owl.?post|official|staff|hbo|warner)/i.test(n)) return { ok: false, why: 'taken' };
  return { ok: true, name: n };
}

// Sohbet metni: kontrol karakterleri temizlenir, bağlantılar kaldırılır (çocuk güvenliği ve korsan link yasağı), küfür yıldızlanır
export function cleanText(raw) {
  let t = String(raw || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  t = t.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link removed]').replace(/\b[a-z0-9-]+\.(?:com|net|org|io|ru|tv|me|xyz|link|ly|gg|to|cc)(?:\/\S*)?\b/gi, '[link removed]');
  t = cleanChat(t);
  return [...t].slice(0, LIMITS.msgLen).join('');
}

// ---------------- Hub: kullanıcılar, bina puanları, şikâyetler (tek örnek) ----------------
export class Hub {
  constructor(store, opts = {}) { this.s = store; this.now = opts.now || (() => Date.now()); this.rooms = opts.rooms || null; }

  async register({ name, house, ip }) {
    const c = checkName(name); if (!c.ok) return { ok: false, why: c.why };
    if (!HOUSES[house]) return { ok: false, why: 'house' };
    const now = this.now();
    const ipk = 'ip:' + (await sha256('owl|' + (ip || ''))).slice(0, 16) + ':' + Math.floor(now / 3600000);
    const used = (await this.s.get(ipk)) || 0;
    if (used >= LIMITS.regPerHour) return { ok: false, why: 'slow' };
    const lower = c.name.toLowerCase();
    if (await this.s.get('n:' + lower)) return { ok: false, why: 'taken' };
    const id = randomId(10), token = randomId(24);
    const user = { id, name: c.name, house, created: now, banned: false, day: '', dayPts: 0, pts: 0 };
    await this.s.put('u:' + id, user);
    await this.s.put('n:' + lower, id);
    await this.s.put('t:' + (await sha256(token)), id);
    await this.s.put(ipk, used + 1);
    return { ok: true, token, user: pub(user) };
  }

  async auth(token) {
    if (!token || typeof token !== 'string' || token.length > 64) return null;
    const id = await this.s.get('t:' + (await sha256(token)));
    if (!id) return null;
    const u = await this.s.get('u:' + id);
    return u || null;
  }

  async award(id, n = 1) {
    const u = await this.s.get('u:' + id); if (!u || u.banned) return 0;
    const d = day(this.now());
    if (u.day !== d) { u.day = d; u.dayPts = 0; }
    const give = Math.max(0, Math.min(n, LIMITS.dayPoints - u.dayPts));
    if (!give) return 0;
    u.dayPts += give; u.pts = (u.pts || 0) + give;
    await this.s.put('u:' + id, u);
    const p = (await this.s.get('points')) || { G: 0, S: 0, R: 0, H: 0 };
    p[u.house] = (p[u.house] || 0) + give;
    await this.s.put('points', p);
    return give;
  }

  async points() {
    const p = (await this.s.get('points')) || { G: 0, S: 0, R: 0, H: 0 };
    return Object.entries(HOUSES).map(([k, h]) => ({ id: k, name: h.name, color: h.color, pts: p[k] || 0 }));
  }

  async report({ token, room, msg, reason }) {
    const u = await this.auth(token); if (!u) return { ok: false, why: 'auth' };
    if (!findRoom(room) || !msg || typeof msg !== 'object') return { ok: false, why: 'bad' };
    const key = 'rep:' + String(this.now()).padStart(15, '0') + ':' + randomId(4);
    await this.s.put(key, {
      key, at: this.now(), room, by: u.name, byId: u.id,
      msg: { id: String(msg.id || '').slice(0, 16), uid: String(msg.uid || '').slice(0, 16), n: String(msg.n || '').slice(0, 24), t: String(msg.t || '').slice(0, LIMITS.msgLen) },
      reason: String(reason || '').slice(0, 40)
    });
    const all = await this.s.list({ prefix: 'rep:' });
    if (all.size > LIMITS.reportsKept) for (const k of [...all.keys()].slice(0, all.size - LIMITS.reportsKept)) await this.s.delete(k);
    return { ok: true };
  }

  async reports() { return [...(await this.s.list({ prefix: 'rep:' })).values()].reverse(); }

  async dismiss(key) { if (String(key).startsWith('rep:')) await this.s.delete(key); return { ok: true }; }

  async ban(uid, on = true) {
    const u = await this.s.get('u:' + uid); if (!u) return { ok: false };
    u.banned = !!on; await this.s.put('u:' + uid, u);
    return { ok: true, user: pub(u) };
  }

  async stats() {
    const users = await this.s.list({ prefix: 'u:' });
    const by = { G: 0, S: 0, R: 0, H: 0 };
    for (const u of users.values()) by[u.house] = (by[u.house] || 0) + 1;
    return { users: users.size, byHouse: by };
  }
}
const pub = (u) => ({ id: u.id, name: u.name, house: u.house, pts: u.pts || 0, banned: !!u.banned });

// ---------------- Room: bir sohbet odası (oda başına bir örnek) ----------------
// peers: Map<conn, user>. conn.send(string) ve conn.close() bekler.
export class Room {
  constructor(id, store, opts = {}) {
    this.id = id; this.s = store; this.peers = new Map(); this.rate = new Map();
    this.now = opts.now || (() => Date.now());
    this.hub = opts.hub;   // { auth(token), award(id) }
  }
  get meta() { return findRoom(this.id); }

  async join(conn, token) {
    const room = this.meta;
    if (!room) return this.refuse(conn, 'no-room');
    const u = await this.hub.auth(token);
    if (!u) return this.refuse(conn, 'auth');
    if (u.banned) return this.refuse(conn, 'banned');
    if (!roomOpen(room, this.now())) return this.refuse(conn, 'closed', { opens: room.opens });
    if (room.house && room.house !== u.house) return this.refuse(conn, 'house');
    this.peers.set(conn, { id: u.id, name: u.name, house: u.house });
    const log = (await this.s.get('log')) || [];
    conn.send(JSON.stringify({ type: 'hello', room: { id: room.id, name: room.name, sp: room.sp, kind: room.kind }, me: pub(u), log, online: this.online() }));
    this.broadcast({ type: 'online', n: this.online() }, conn);
    return true;
  }
  refuse(conn, why, extra) { conn.send(JSON.stringify(Object.assign({ type: 'refused', why }, extra || {}))); conn.close(); return false; }
  online() { return new Set([...this.peers.values()].map((p) => p.id)).size; }
  leave(conn) { if (this.peers.delete(conn)) this.broadcast({ type: 'online', n: this.online() }); }

  async message(conn, raw) {
    const me = this.peers.get(conn); if (!me) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.type === 'ping') return conn.send('{"type":"pong"}');
    if (m.type !== 'say') return;
    const now = this.now();
    const r = this.rate.get(me.id) || { last: 0, times: [] };
    r.times = r.times.filter((t) => now - t < LIMITS.burstMs);
    if (now - r.last < LIMITS.minGapMs || r.times.length >= LIMITS.burst) return conn.send(JSON.stringify({ type: 'slow' }));
    const t = cleanText(m.text);
    if (!t) return;
    r.last = now; r.times.push(now); this.rate.set(me.id, r);
    const room = this.meta;
    const sp = Math.max(room.sp || 0, m.spoiler ? BOOKS : 0);
    const msg = { id: randomId(8), uid: me.id, n: me.name, h: me.house, t, sp, at: now };
    const log = (await this.s.get('log')) || [];
    log.push(msg); while (log.length > LIMITS.history) log.shift();
    await this.s.put('log', log);
    this.broadcast({ type: 'msg', msg });
    let pts = 0; try { pts = await this.hub.award(me.id, 1); } catch (e) {}
    if (pts) conn.send(JSON.stringify({ type: 'points', add: pts }));
  }

  // yönetici: mesaj sil / kullanıcıyı at
  async remove(msgId) {
    const log = (await this.s.get('log')) || [];
    const next = log.filter((m) => m.id !== msgId);
    if (next.length !== log.length) { await this.s.put('log', next); this.broadcast({ type: 'del', id: msgId }); }
    return { ok: true };
  }
  async kick(uid, purge) {
    for (const [c, p] of this.peers) if (p.id === uid) { try { c.send('{"type":"refused","why":"banned"}'); c.close(); } catch (e) {} this.peers.delete(c); }
    if (purge) {
      const log = (await this.s.get('log')) || [];
      const gone = log.filter((m) => m.uid === uid).map((m) => m.id);
      await this.s.put('log', log.filter((m) => m.uid !== uid));
      for (const id of gone) this.broadcast({ type: 'del', id });
    }
    return { ok: true };
  }
  broadcast(obj, except) {
    const s = JSON.stringify(obj);
    for (const c of this.peers.keys()) if (c !== except) { try { c.send(s); } catch (e) { this.peers.delete(c); } }
  }
}

export function publicRooms(now) {
  return roomList().map((r) => ({ id: r.id, name: r.name, desc: r.desc, kind: r.kind, house: r.house || null, sp: r.sp, opens: r.opens || null, airs: r.airs || null, open: roomOpen(r, now) }));
}

export async function isAdmin(key) { return (await sha256(key || '')) === ADMIN_HASH; }
