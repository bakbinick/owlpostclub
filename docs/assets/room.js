(function () {
  const { el, call, store, HOUSES, WS, NEKO, toast, level, spLabel } = OPC;
  document.querySelectorAll('.nekolink').forEach((a) => (a.href = NEKO));
  const token = store.get('token', null);
  let me = store.get('me', null);
  if (!token || !me) { location.replace('sort.html'); return; }
  const qs = new URLSearchParams(location.search);
  const roomId = (qs.get('r') || 'hall').replace(/[^a-z0-9-]/g, '');
  const $ = (id) => document.getElementById(id);
  const msgsBox = $('msgs');
  let msgs = [], revealed = new Set(), spoiler = false, ws = null, tries = 0, pingT = null, closedFor = null;

  // ---- spoiler kilidi ----
  const prog = store.get('progress', { ep: 0, books: false });
  $('prog').value = String(prog.ep || 0); $('books').checked = !!prog.books;
  const saveProg = () => { store.set('progress', { ep: +$('prog').value, books: $('books').checked }); render(); };
  $('prog').addEventListener('change', saveProg); $('books').addEventListener('change', saveProg);
  $('spBtn').addEventListener('click', () => {
    spoiler = !spoiler; $('spBtn').classList.toggle('on', spoiler); $('spBtn').setAttribute('aria-pressed', String(spoiler));
    $('spBtn').textContent = spoiler ? 'Spoiler: on' : 'Mark as spoiler';
  });

  // ---- odalar ----
  async function loadRooms() {
    const r = await call('/api/rooms').catch(() => ({ rooms: [] }));
    const rooms = (r.rooms || []).filter((x) => x.kind !== 'house' || x.house === me.house)
      .filter((x) => x.kind !== 'episode' || x.open || x.opens - (r.now || Date.now()) < 14 * 864e5);
    const cur = rooms.find((x) => x.id === roomId);
    if (cur) { $('title').textContent = cur.name; $('sub').textContent = cur.desc; document.title = cur.name + ' – Owl Post Club'; }
    const groups = [['Rooms', rooms.filter((x) => x.kind === 'open')], ['Episode nights', rooms.filter((x) => x.kind === 'episode')], ['Your house', rooms.filter((x) => x.kind === 'house')]];
    $('sideRooms').replaceChildren(...groups.flatMap(([h, list]) => list.length ? [el('div', { class: 'h' }, h), ...list.map((x) =>
      el('a', { href: x.open ? 'room.html?r=' + x.id : '#', class: (x.id === roomId ? 'on' : '') + (x.open ? '' : ' locked'), 'aria-current': x.id === roomId ? 'page' : false, 'aria-disabled': x.open ? false : 'true' },
        el('span', {}, x.kind === 'house' ? el('span', { class: 'dot', style: { width: '10px', height: '10px', background: HOUSES[me.house].color, marginRight: '8px' } }) : null, x.name.replace(/^(Premiere|Episode) night · /, '')),
        x.open ? null : el('span', { class: 'muted', style: { fontSize: '12px' } }, new Date(x.opens).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))))] : []));
    $('roomSel').replaceChildren(...rooms.filter((x) => x.open).map((x) => el('option', { value: x.id, selected: x.id === roomId }, x.name)));
    $('roomSel').onchange = () => { location.href = 'room.html?r=' + $('roomSel').value; };
  }

  async function loadCup() {
    const h = await call('/api/houses').catch(() => null); if (!h || !h.houses) return;
    $('cup').replaceChildren(...h.houses.sort((a, b) => b.pts - a.pts).map((x) =>
      el('div', { class: 'cup' }, el('span', { class: 'dot', style: { width: '10px', height: '10px', background: x.color } }), el('span', {}, x.name), el('span', { class: 'muted' }, x.pts))));
    $('mine').textContent = 'You are ' + me.name + ' of ' + HOUSES[me.house].name + '. +1 point per message, up to 20 a day.';
  }

  // ---- mesajlar ----
  const time = (t) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  function msgNode(m) {
    const h = HOUSES[m.h] || { name: '', color: '#888' };
    const hidden = m.sp > level() && m.uid !== me.id && !revealed.has(m.id);
    const rep = el('button', { class: 'rep', type: 'button', 'aria-label': 'Report message from ' + m.n }, 'report');
    rep.addEventListener('click', async () => {
      if (rep.dataset.sure !== '1') { rep.dataset.sure = '1'; rep.textContent = 'report? tap again'; setTimeout(() => { rep.dataset.sure = ''; rep.textContent = 'report'; }, 4000); return; }
      rep.disabled = true;
      const r = await call('/api/report', { token, room: roomId, msg: m, reason: 'user' }).catch(() => ({}));
      rep.textContent = r.ok ? 'reported, thank you' : 'could not report';
    });
    const body = hidden
      ? el('button', { class: 'hid', type: 'button', onclick: () => { revealed.add(m.id); render(); } }, spLabel(m.sp) + ' hidden · tap to show anyway')
      : el('div', { class: 'txt' }, m.t);
    return el('div', { class: 'm', 'data-id': m.id },
      el('div', { class: 'av', style: { borderColor: h.color }, 'aria-hidden': 'true' }, m.n[0]),
      el('div', { style: { minWidth: '0', flex: '1' } },
        el('div', { class: 'who' }, el('b', {}, m.n), el('span', {}, ' · ' + h.name + ' · ' + time(m.at)), m.uid !== me.id ? rep : null,
          m.sp > 0 && !hidden ? el('span', { class: 'tag soon', style: { marginLeft: '8px', fontSize: '11px', padding: '2px 8px' } }, m.sp >= 99 ? 'book spoiler' : 'spoiler') : null),
        body));
  }
  function render() {
    const atBottom = msgsBox.scrollHeight - msgsBox.scrollTop - msgsBox.clientHeight < 80;
    const nodes = msgs.map(msgNode);
    if (!msgs.length) nodes.push(el('div', { class: 'sys' }, 'No messages yet. Say hello!'));
    if (qs.get('new') === '1') nodes.unshift(el('div', { class: 'sys' }, 'Welcome, ' + me.name + '! Set your spoiler lock above, then say hello.'));
    if (closedFor) nodes.push(el('div', { class: 'sys' }, closedFor));
    msgsBox.replaceChildren(...nodes);
    if (atBottom || msgs.length < 30) msgsBox.scrollTop = msgsBox.scrollHeight;
  }

  // ---- bağlantı ----
  function connect() {
    ws = new WebSocket(WS + '/ws/' + roomId + '?token=' + encodeURIComponent(token));
    ws.onopen = () => { tries = 0; clearInterval(pingT); pingT = setInterval(() => ws.readyState === 1 && ws.send('{"type":"ping"}'), 25000); };
    ws.onmessage = (e) => {
      let d; try { d = JSON.parse(e.data); } catch (x) { return; }
      if (d.type === 'hello') { msgs = d.log || []; me = Object.assign(me, d.me); store.set('me', me); $('onlineN').textContent = d.online + ' here'; closedFor = null; render(); }
      else if (d.type === 'msg') { msgs.push(d.msg); if (msgs.length > 300) msgs.shift(); render(); }
      else if (d.type === 'del') { msgs = msgs.filter((m) => m.id !== d.id); render(); }
      else if (d.type === 'online') $('onlineN').textContent = d.n + ' here';
      else if (d.type === 'slow') toast('Slow down a little, the owls are tired.');
      else if (d.type === 'points') loadCup();
      else if (d.type === 'refused') {
        closedFor = ({ auth: 'Your account was not found. Get sorted again to join.', banned: 'Your account has been blocked for breaking the rules.', closed: 'This room opens ' + (d.opens ? new Date(d.opens).toLocaleString() : 'soon') + '.', house: 'This common room is for another house.', 'no-room': 'This room does not exist.' })[d.why] || 'You cannot join this room.';
        if (d.why === 'auth') { store.del('token'); store.del('me'); }
        tries = 99; render();
      }
    };
    ws.onclose = () => {
      clearInterval(pingT);
      if (tries >= 99) return;
      tries++; setTimeout(connect, Math.min(15000, 1000 * 2 ** tries));
    };
  }

  $('say').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = $('text').value.trim(); if (!t || !ws || ws.readyState !== 1) return;
    ws.send(JSON.stringify({ type: 'say', text: t, spoiler }));
    $('text').value = '';
    if (spoiler) $('spBtn').click();
  });

  // ---- menü ----
  const menu = el('div', { class: 'card', role: 'menu', style: { position: 'fixed', right: '20px', top: '80px', zIndex: '40', display: 'none', flexDirection: 'column', gap: '8px', padding: '14px', minWidth: '240px', boxShadow: '0 10px 40px #000a' } },
    el('button', { class: 'btn ghost', role: 'menuitem', onclick: async () => { try { await navigator.clipboard.writeText(token); toast('Owl key copied. Keep it secret!'); } catch (e) { prompt('Your owl key (keep it secret):', token); } } }, 'My owl key'),
    el('div', { class: 'muted', style: { fontSize: '12px', lineHeight: '1.5', padding: '0 4px' } }, 'Use it to sign in on another device. Anyone with this key can post as you.'),
    el('a', { class: 'btn ghost', role: 'menuitem', href: 'rules.html' }, 'Rules'),
    el('button', { class: 'btn ghost', role: 'menuitem', onclick: () => { store.del('token'); store.del('me'); location.href = './'; } }, 'Sign out on this device'));
  document.body.append(menu);
  $('menuBtn').addEventListener('click', () => { const open = menu.style.display === 'none'; menu.style.display = open ? 'flex' : 'none'; $('menuBtn').setAttribute('aria-expanded', String(open)); });

  loadRooms(); loadCup(); render(); connect();
})();
