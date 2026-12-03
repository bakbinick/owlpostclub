// HTTP yolları (Cloudflare ve yerel test sunucusu aynı kodu kullanır).
// deps.hub: Hub yöntemleri (async), deps.room(id, method, args): odadaki yönetici işlemleri.
import { publicRooms, isAdmin } from './core.mjs';
import { roomList } from './config.mjs';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' };
export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, CORS) });
async function body(req) { try { return await req.json(); } catch (e) { return {}; } }

export async function api(req, deps, now = Date.now()) {
  const url = new URL(req.url), p = url.pathname;
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || '';

  if (p === '/api/rooms') return json({ now, rooms: publicRooms(now) });
  if (p === '/api/houses') return json({ houses: await deps.hub.points() });
  if (p === '/api/register' && req.method === 'POST') {
    const b = await body(req);
    const r = await deps.hub.register({ name: b.name, house: b.house, ip });
    return json(r, r.ok ? 200 : 400);
  }
  if (p === '/api/me' && req.method === 'POST') {
    const u = await deps.hub.auth((await body(req)).token);
    return u ? json({ ok: true, user: { id: u.id, name: u.name, house: u.house, pts: u.pts || 0, banned: !!u.banned } }) : json({ ok: false }, 401);
  }
  if (p === '/api/report' && req.method === 'POST') {
    const b = await body(req);
    const r = await deps.hub.report({ token: b.token, room: b.room, msg: b.msg, reason: b.reason });
    return json(r, r.ok ? 200 : 400);
  }

  if (p.startsWith('/admin/')) {
    if (!(await isAdmin(url.searchParams.get('key')))) return new Response('forbidden', { status: 403 });
    if (p === '/admin/reports') return json({ stats: await deps.hub.stats(), reports: await deps.hub.reports() });
    if (p === '/admin/act' && req.method === 'POST') {
      const b = await body(req);
      if (b.act === 'dismiss') return json(await deps.hub.dismiss(b.key));
      if (b.act === 'delete') { await deps.room(b.room, 'remove', [b.msgId]); await deps.hub.dismiss(b.key); return json({ ok: true }); }
      if (b.act === 'ban') {
        const r = await deps.hub.ban(b.uid, true);
        for (const room of roomList()) await deps.room(room.id, 'kick', [b.uid, true]);
        if (b.key) await deps.hub.dismiss(b.key);
        return json(r);
      }
      if (b.act === 'unban') return json(await deps.hub.ban(b.uid, false));
      return json({ ok: false }, 400);
    }
  }
  return null;
}
