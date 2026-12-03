(function () {
  const { call, el, store, HOUSES, NEKO } = OPC;
  document.querySelectorAll('.nekolink').forEach((a) => (a.href = NEKO));
  const me = store.get('me', null);
  if (me) {
    const h = HOUSES[me.house] || {};
    document.getElementById('joinTop').textContent = 'Open chat';
    document.getElementById('joinTop').href = 'room.html?r=hall';
    const cta = document.getElementById('cta');
    cta.replaceChildren(
      el('a', { class: 'btn', href: 'room.html?r=hall' }, 'Continue as ' + me.name),
      el('span', { class: 'muted', style: { alignSelf: 'center', fontSize: '15px' } }, h.name || '')
    );
    document.getElementById('cupLink').replaceWith(el('span', { class: 'muted', style: { fontSize: '14px' } }, 'You play for ' + (h.name || '') + '.'));
  }

  let rooms = [], serverOffset = 0;
  const fmt = (t) => new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  function countdown() {
    const now = Date.now() + serverOffset;
    const next = rooms.filter((r) => r.kind === 'episode' && r.airs > now).sort((a, b) => a.airs - b.airs)[0];
    const live = rooms.filter((r) => r.kind === 'episode' && r.airs <= now && now - r.airs < 3 * 3600 * 1000)[0];
    if (live) {
      document.getElementById('cdTitle').textContent = 'On air now';
      document.getElementById('cd').style.display = 'none';
      document.getElementById('cdText').replaceChildren(el('a', { class: 'btn', href: 'room.html?r=' + live.id }, 'Join ' + live.name));
      return;
    }
    if (!next) { document.getElementById('cdTitle').textContent = 'Season 1 has ended'; document.getElementById('cd').style.display = 'none'; document.getElementById('cdText').textContent = 'Thank you for watching with us. The House Cup results are in the Great Hall.'; return; }
    let ms = next.airs - now;
    const d = Math.floor(ms / 864e5); ms -= d * 864e5;
    const h = Math.floor(ms / 36e5); ms -= h * 36e5;
    document.getElementById('cdD').textContent = d;
    document.getElementById('cdH').textContent = h;
    document.getElementById('cdM').textContent = Math.floor(ms / 6e4);
    document.getElementById('cdTitle').textContent = next.name.replace(/^.*· /, 'Next · ');
    document.getElementById('cdText').textContent = fmt(next.airs) + ' (your time). The room opens one hour before.';
  }

  function renderRooms() {
    const now = Date.now() + serverOffset;
    const shown = rooms.filter((r) => r.kind !== 'house').filter((r) => r.kind !== 'episode' || r.open || r.opens - now < 14 * 864e5);
    const list = shown.map((r) => {
      const tag = r.open ? el('span', { class: 'tag open' }, 'Open') : el('span', { class: 'tag soon' }, new Date(r.opens).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
      return el('a', { href: r.open ? 'room.html?r=' + r.id : '#', style: { display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 16px', background: 'var(--deep)', borderRadius: '14px', textDecoration: 'none', color: 'var(--text)' } },
        el('span', { style: { flex: '1', minWidth: '0' } },
          el('span', { style: { display: 'block', fontWeight: '600', fontSize: '16px' } }, r.name),
          el('span', { class: 'muted', style: { display: 'block', fontSize: '14px', paddingTop: '3px' } }, r.desc)),
        tag);
    });
    list.push(el('div', { style: { display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 16px', background: 'var(--deep)', borderRadius: '14px' } },
      el('span', { style: { flex: '1' } }, el('span', { style: { display: 'block', fontWeight: '600', fontSize: '16px' } }, 'House common rooms'),
        el('span', { class: 'muted', style: { display: 'block', fontSize: '14px', paddingTop: '3px' } }, 'A private room for each house. Get sorted to get in.')),
      el('span', { class: 'tag open' }, 'Members')));
    document.getElementById('roomList').replaceChildren(...list);
  }

  async function load() {
    try {
      const r = await call('/api/rooms');
      rooms = r.rooms || []; serverOffset = (r.now || Date.now()) - Date.now();
      renderRooms(); countdown(); setInterval(countdown, 30000);
    } catch (e) { document.getElementById('roomList').replaceChildren(el('p', { class: 'muted' }, 'Could not reach the owls. Try again in a minute.')); }
    try {
      const h = await call('/api/houses');
      const max = Math.max(1, ...h.houses.map((x) => x.pts));
      document.getElementById('cupList').replaceChildren(...h.houses.sort((a, b) => b.pts - a.pts).map((x) =>
        el('div', { style: { padding: '6px 0' } },
          el('div', { class: 'cup' }, el('span', { class: 'dot', style: { background: x.color } }), el('span', { style: { fontWeight: '600' } }, x.name), el('span', { class: 'muted', style: { fontSize: '14px' } }, x.pts + ' pts')),
          el('div', { style: { height: '6px', background: 'var(--deep)', borderRadius: '6px', marginTop: '6px' } }, el('div', { style: { height: '6px', width: Math.round((x.pts / max) * 100) + '%', background: x.color, borderRadius: '6px' } })))));
    } catch (e) {}
  }
  load();
})();
