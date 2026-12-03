// Sunucu mantığı testleri: node tests/logic.mjs
import assert from 'node:assert/strict';
import { Hub, Room, cleanText, checkName, LIMITS, isAdmin, publicRooms } from '../server/src/core.mjs';
import { api } from '../server/src/api.mjs';
import { MemStore } from './mem.mjs';

let clock = Date.parse('2026-12-26T10:00:00Z');
const now = () => clock;
let ok = 0;
const t = async (name, fn) => { await fn(); ok++; console.log('OK  ', name); };

const conn = () => { const c = { out: [], closed: false, send: (s) => c.out.push(JSON.parse(s)), close: () => { c.closed = true; } }; c.last = (type) => [...c.out].reverse().find((m) => m.type === type); return c; };

await t('isim kuralları', () => {
  assert.equal(checkName('moonlit_quill').ok, true);
  assert.equal(checkName('ab').why, 'format');
  assert.equal(checkName('with space').why, 'format');
  assert.equal(checkName('fuck_you').why, 'rude');
  assert.equal(checkName('Admin123').why, 'taken');
});

await t('metin temizleme: link ve küfür', () => {
  assert.equal(cleanText('watch at https://piratesite.com/x now'), 'watch at [link removed] now');
  assert.equal(cleanText('go to freestream.to please'), 'go to [link removed] please');
  assert.match(cleanText('this is shit'), /s\*\*\*/);
  assert.equal(cleanText('a'.repeat(1000)).length, LIMITS.msgLen);
  assert.equal(cleanText('   '), '');
});

const hub = new Hub(new MemStore(), { now });
let A, B, C;
await t('kayıt + tekrar isim + ip sınırı', async () => {
  A = await hub.register({ name: 'moonlit_quill', house: 'R', ip: '1.1.1.1' });
  assert.equal(A.ok, true); assert.ok(A.token.length >= 20);
  assert.equal((await hub.register({ name: 'MOONLIT_QUILL', house: 'G', ip: '1.1.1.2' })).why, 'taken');
  assert.equal((await hub.register({ name: 'someone', house: 'X', ip: '1.1.1.2' })).why, 'house');
  B = await hub.register({ name: 'badger_brew', house: 'H', ip: '2.2.2.2' });
  C = await hub.register({ name: 'lionheart', house: 'G', ip: '3.3.3.3' });
  for (let i = 0; i < 5; i++) await hub.register({ name: 'spam' + i, house: 'G', ip: '9.9.9.9' });
  assert.equal((await hub.register({ name: 'spam9', house: 'G', ip: '9.9.9.9' })).why, 'slow');
  assert.equal((await hub.auth(A.token)).name, 'moonlit_quill');
  assert.equal(await hub.auth('nope'), null);
});

await t('puanlar: günlük üst sınır', async () => {
  let got = 0; for (let i = 0; i < 30; i++) got += await hub.award(A.user.id, 1);
  assert.equal(got, LIMITS.dayPoints);
  clock += 24 * 3600 * 1000;
  assert.equal(await hub.award(A.user.id, 1), 1);
  const R = (await hub.points()).find((h) => h.id === 'R');
  assert.equal(R.pts, LIMITS.dayPoints + 1);
});

const rooms = {};
const room = (id) => rooms[id] || (rooms[id] = new Room(id, new MemStore(), { now, hub }));

await t('oda: katıl, yaz, herkes görür, geçmiş', async () => {
  const a = conn(), b = conn();
  assert.equal(await room('hall').join(a, A.token), true);
  assert.equal(await room('hall').join(b, B.token), true);
  assert.equal(a.last('online').n, 2);
  await room('hall').message(a, JSON.stringify({ type: 'say', text: 'Hello hall' }));
  assert.equal(b.last('msg').msg.t, 'Hello hall');
  assert.equal(b.last('msg').msg.sp, 0);
  assert.equal(a.last('points').add, 1);
  const c = conn(); await room('hall').join(c, C.token);
  assert.equal(c.last('hello').log.length, 1);
});

await t('oda: hız sınırı', async () => {
  const a = conn(); await room('theories').join(a, A.token);
  await room('theories').message(a, JSON.stringify({ type: 'say', text: 'one' }));
  await room('theories').message(a, JSON.stringify({ type: 'say', text: 'two' }));
  assert.ok(a.last('slow'));
  clock += 2000;
  await room('theories').message(a, JSON.stringify({ type: 'say', text: 'three' }));
  assert.equal(a.last('msg').msg.t, 'three');
});

await t('spoiler seviyeleri: işaretli = kitap, bölüm odası = bölüm', async () => {
  const a = conn(); await room('hall').join(a, A.token); clock += 2000;
  await room('hall').message(a, JSON.stringify({ type: 'say', text: 'big twist', spoiler: true }));
  assert.equal(a.last('msg').msg.sp, 99);
  const e = conn(); await room('ep1').join(e, A.token); clock += 2000;
  await room('ep1').message(e, JSON.stringify({ type: 'say', text: 'that ending' }));
  assert.equal(e.last('msg').msg.sp, 2);
});

await t('bölüm odası açılmadan girilemez, bina odası sadece üyelerine', async () => {
  const e = conn(); await room('ep8').join(e, A.token);
  assert.equal(e.last('refused').why, 'closed'); assert.equal(e.closed, true);
  const h = conn(); await room('house-G').join(h, A.token);
  assert.equal(h.last('refused').why, 'house');
  const g = conn(); assert.equal(await room('house-G').join(g, C.token), true);
  const x = conn(); await room('hall').join(x, 'bad-token'); assert.equal(x.last('refused').why, 'auth');
});

await t('şikâyet → admin: mesaj sil, kullanıcıyı yasakla', async () => {
  const a = conn(), b = conn(); await room('hall').join(a, A.token); await room('hall').join(b, B.token); clock += 2000;
  await room('hall').message(b, JSON.stringify({ type: 'say', text: 'rude stuff' }));
  const msg = a.last('msg').msg;
  assert.equal((await hub.report({ token: A.token, room: 'hall', msg, reason: 'rude' })).ok, true);
  const reps = await hub.reports(); assert.equal(reps.length, 1); assert.equal(reps[0].msg.n, 'badger_brew');
  const deps = { hub, room: (id, m, a2) => room(id)[m](...a2) };
  const key = 'test-wrong';
  assert.equal((await api(new Request('http://x/admin/reports?key=' + key), deps)).status, 403);
  // gerçek anahtar yalnızca Nick'te; testte isAdmin'i yerinde doğrularız
  assert.equal(await isAdmin(key), false);
  await room('hall').remove(msg.id);
  assert.equal(a.last('del').id, msg.id);
  await hub.ban(B.user.id, true); await room('hall').kick(B.user.id, true);
  assert.equal(b.closed, true);
  const b2 = conn(); await room('hall').join(b2, B.token); assert.equal(b2.last('refused').why, 'banned');
  assert.equal(await hub.award(B.user.id, 1), 0);
});

await t('api: odalar, kayıt, me', async () => {
  const deps = { hub, room: (id, m, a2) => room(id)[m](...a2) };
  const r = await (await api(new Request('http://x/api/rooms'), deps, Date.parse('2026-12-20T00:00:00Z'))).json();
  assert.equal(r.rooms.find((x) => x.id === 'ep1').open, false);
  assert.equal(r.rooms.find((x) => x.id === 'hall').open, true);
  const reg = await api(new Request('http://x/api/register', { method: 'POST', body: JSON.stringify({ name: 'kestrel_reads', house: 'S' }), headers: { 'x-forwarded-for': '7.7.7.7' } }), deps);
  const rj = await reg.json(); assert.equal(rj.ok, true);
  const me = await (await api(new Request('http://x/api/me', { method: 'POST', body: JSON.stringify({ token: rj.token }) }), deps)).json();
  assert.equal(me.user.house, 'S');
  assert.equal(publicRooms(Date.now()).length, 14);
});

console.log(`\n${ok} test geçti`);
