// Owl Post Club sohbet sunucusu – Cloudflare Worker + Durable Objects.
// HUB: tek örnek (kullanıcılar, bina puanları, şikâyetler). ROOM: oda başına bir örnek (canlı sohbet + son 150 mesaj).
// Bağlantı: wss://<sunucu>/ws/<oda>?token=<anahtar>
import { Hub, Room } from './core.mjs';
import { api, json } from './api.mjs';
import { findRoom } from './config.mjs';

const hubStub = (env) => env.HUB.get(env.HUB.idFromName('hub'));
async function rpc(stub, m, a) {
  const r = await stub.fetch('https://do/rpc', { method: 'POST', body: JSON.stringify({ m, a }) });
  return r.json();
}
const hubProxy = (env) => new Proxy({}, { get: (_, m) => (...a) => rpc(hubStub(env), m, a) });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/ws\/([a-z0-9-]{2,20})$/);
    if (m) {
      if (!findRoom(m[1])) return new Response('no room', { status: 404 });
      return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
    }
    const res = await api(req, {
      hub: hubProxy(env),
      room: (id, method, args) => rpc(env.ROOMS.get(env.ROOMS.idFromName(id)), method, args)
    });
    return res || new Response('Owl Post Club', { status: 404 });
  }
};

export class HubDO {
  constructor(state, env) { this.hub = new Hub(state.storage); }
  async fetch(req) {
    const { m, a } = await req.json();
    const allowed = ['register', 'auth', 'award', 'points', 'report', 'reports', 'dismiss', 'ban', 'stats'];
    if (!allowed.includes(m)) return json({ error: 'method' }, 400);
    return json(await this.hub[m](...(a || [])));
  }
}

export class RoomDO {
  constructor(state, env) {
    this.state = state; this.env = env; this.room = null;
  }
  get core() {
    if (!this.room) this.room = new Room(this.roomId, this.state.storage, { hub: hubProxy(this.env) });
    return this.room;
  }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/rpc') {
      const { m, a } = await req.json();
      if (!this.roomId) this.roomId = (await this.state.storage.get('id')) || '';
      if (!['remove', 'kick'].includes(m) || !this.roomId) return json({ ok: true });
      return json(await this.core[m](...(a || [])));
    }
    if (req.headers.get('upgrade') !== 'websocket') return new Response('websocket', { status: 426 });
    const id = url.pathname.split('/').pop();
    if (!this.roomId) { this.roomId = id; await this.state.storage.put('id', id); }
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    const conn = { send: (s) => server.send(s), close: () => { try { server.close(1000, 'bye'); } catch (e) {} } };
    server.addEventListener('message', (e) => this.core.message(conn, e.data));
    server.addEventListener('close', () => this.core.leave(conn));
    server.addEventListener('error', () => this.core.leave(conn));
    this.core.join(conn, url.searchParams.get('token'));
    return new Response(null, { status: 101, webSocket: client });
  }
}
