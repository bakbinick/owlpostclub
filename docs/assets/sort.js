// Seçmen Şapka: 8 soru, her cevap binalara gizli puan verir. Sorular Owl Post Club'a özel yazıldı (resmi testten alınmadı).
(function () {
  const { el, call, store, HOUSES } = OPC;
  const Q = [
    { q: 'You find a door in the castle that was not there yesterday. What do you do?', a: [
      ['Open it right away. Whatever is behind it, I want to see it first.', { G: 3 }],
      ['Study it. Who built it, why now, and what does the lock tell me?', { R: 3 }],
      ['Go and get my friends. Nobody should explore it alone.', { H: 3 }],
      ['Keep it to myself for now. A secret door could be very useful.', { S: 3 }]] },
    { q: 'What would your friends say you are best at?', a: [
      ['Standing up for people, even when it costs me.', { G: 3 }],
      ['Explaining things and having an answer for everything.', { R: 3 }],
      ['Being there. I show up, every time.', { H: 3 }],
      ['Getting things done. I always have a plan.', { S: 3 }]] },
    { q: 'Pick a smell for a love potion.', a: [
      ['A campfire after a long day outside.', { G: 2, H: 1 }],
      ['Old books and fresh ink.', { R: 3 }],
      ['Bread baking in a warm kitchen.', { H: 3 }],
      ['The sea at night, cold and deep.', { S: 2, R: 1 }]] },
    { q: 'A classmate is copying your homework without asking. You…', a: [
      ['Call it out, loudly, in front of everyone.', { G: 3 }],
      ['Leave a mistake in it on purpose and see if they notice.', { S: 2, R: 1 }],
      ['Talk to them quietly. Maybe they are struggling.', { H: 3 }],
      ['Explain the topic so they do not need to copy next time.', { R: 2, H: 1 }]] },
    { q: 'Which class would you never skip?', a: [
      ['Defence. I want to be ready for anything.', { G: 3 }],
      ['Charms. Every spell is a little puzzle.', { R: 3 }],
      ['Herbology. Calm, green and useful.', { H: 3 }],
      ['Potions. Precise, powerful and a bit dangerous.', { S: 3 }]] },
    { q: 'How do you want to be remembered?', a: [
      ['As someone who was brave when it mattered.', { G: 3 }],
      ['As someone who discovered something new.', { R: 3 }],
      ['As a good friend who made people feel at home.', { H: 3 }],
      ['As someone great. People will know my name.', { S: 3 }]] },
    { q: 'You have one free evening. Where are you?', a: [
      ['Out on the grounds, flying or exploring.', { G: 2, S: 1 }],
      ['In the library until they turn the lights off.', { R: 3 }],
      ['In the common room with snacks and everyone.', { H: 3 }],
      ['Somewhere quiet, planning my next move.', { S: 3 }]] },
    { q: 'Choose one thing to carry with you.', a: [
      ['A sword. Simple and honest.', { G: 3 }],
      ['A notebook that never runs out of pages.', { R: 3 }],
      ['A cup that keeps anything warm, to share.', { H: 3 }],
      ['A ring that lets me hear what people really think.', { S: 3 }]] }
  ];
  const app = document.getElementById('app');
  const score = { G: 0, R: 0, H: 0, S: 0 };
  let i = 0, chosen = null;

  if (store.get('me', null)) {
    const me = store.get('me');
    app.replaceChildren(el('h1', { style: { fontSize: '40px' } }, 'You are already sorted.'),
      el('p', { class: 'body', style: { fontSize: '17px', margin: '0' } }, 'You are ' + me.name + ' of ' + HOUSES[me.house].name + '.'),
      el('div', {}, el('a', { class: 'btn', href: 'room.html?r=hall' }, 'Go to the Great Hall')));
    return;
  }

  function intro() {
    app.replaceChildren(
      el('span', { class: 'pill', style: { alignSelf: 'flex-start' } }, 'The sorting'),
      el('h1', { style: { fontSize: '46px', lineHeight: '1.08' } }, 'Eight questions. One house.'),
      el('p', { class: 'body', style: { fontSize: '17px', lineHeight: '1.6', margin: '0' } }, 'There are no wrong answers. Pick what feels most like you, not what sounds best. If you disagree with the result, you can choose your own house at the end.'),
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '12px' } }, el('button', { class: 'btn', onclick: ask }, 'Start'), el('button', { class: 'btn ghost', onclick: keyLogin }, 'I already have an owl key')));
  }
  function keyLogin() {
    const k = el('input', { type: 'text', id: 'key', autocomplete: 'off', spellcheck: 'false' });
    const err = el('div', { class: 'err', role: 'alert' });
    app.replaceChildren(
      el('h1', { style: { fontSize: '40px' } }, 'Welcome back'),
      el('p', { class: 'body', style: { margin: '0', lineHeight: '1.6' } }, 'Paste the owl key you copied from your other device (menu in any room → “My owl key”).'),
      el('label', { for: 'key', style: { fontWeight: '600' } }, 'Owl key'), k, err,
      el('div', { style: { display: 'flex', gap: '12px' } },
        el('button', { class: 'btn', onclick: async () => {
          const r = await call('/api/me', { token: k.value.trim() }).catch(() => ({}));
          if (r.ok) { store.set('token', k.value.trim()); store.set('me', r.user); location.href = 'room.html?r=hall'; }
          else err.textContent = 'That key did not work. Check it and try again.';
        } }, 'Sign in'),
        el('button', { class: 'btn ghost', onclick: intro }, 'Back')));
    k.focus();
  }
  function ask() {
    const q = Q[i];
    const opts = [...q.a].sort(() => Math.random() - 0.5);
    app.replaceChildren(
      el('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': Q.length, 'aria-valuenow': i }, el('div', { style: { width: (i / Q.length) * 100 + '%' } })),
      el('div', { class: 'muted', style: { fontSize: '14px' } }, 'Question ' + (i + 1) + ' of ' + Q.length),
      el('h2', { style: { fontSize: '30px', lineHeight: '1.2' } }, q.q),
      el('div', { class: 'opts' }, opts.map(([text, w]) => el('button', { class: 'opt', onclick: () => pick(w) }, text))));
  }
  function pick(w) {
    for (const [k, v] of Object.entries(w)) score[k] += v;
    i++; i < Q.length ? ask() : result();
  }
  function result() {
    const best = Object.entries(score).sort((a, b) => b[1] - a[1] || Math.random() - 0.5)[0][0];
    chosen = best;
    const h = HOUSES[best];
    const name = el('input', { type: 'text', id: 'name', maxlength: 20, autocomplete: 'nickname', placeholder: 'e.g. moonlit_quill' });
    const age = el('input', { type: 'checkbox', id: 'age' });
    const err = el('div', { class: 'err', role: 'alert' });
    const houseBtns = Object.entries(HOUSES).map(([k, x]) => el('button', { type: 'button', class: 'hbtn' + (k === best ? ' on' : ''), 'data-k': k, 'aria-pressed': k === best ? 'true' : 'false', onclick: (e) => {
      chosen = k; document.querySelectorAll('.hbtn').forEach((b) => { b.classList.toggle('on', b.dataset.k === k); b.setAttribute('aria-pressed', b.dataset.k === k ? 'true' : 'false'); });
    } }, el('span', { class: 'dot', style: { background: x.color } }), x.name));
    const go = el('button', { class: 'btn', onclick: async () => {
      err.textContent = '';
      if (!age.checked) { err.textContent = 'Please confirm you are 13 or older and accept the rules.'; return; }
      go.disabled = true;
      const r = await call('/api/register', { name: name.value.trim(), house: chosen }).catch(() => ({ why: 'net' }));
      go.disabled = false;
      if (r.ok) { store.set('token', r.token); store.set('me', r.user); location.href = 'room.html?r=hall&new=1'; return; }
      err.textContent = ({ format: 'Use 3–20 letters, numbers, dots, dashes or underscores. No spaces.', rude: 'Please pick a friendlier name.', taken: 'That name is taken. Try another.', slow: 'Too many new accounts from your network. Try again in an hour.', net: 'Could not reach the owls. Check your connection.' })[r.why] || 'Something went wrong. Try again.';
    } }, 'Join Owl Post Club');
    app.replaceChildren(
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '14px' } }, el('span', { class: 'dot', style: { width: '22px', height: '22px', background: h.color } }), el('span', { class: 'muted', style: { fontSize: '14px', fontWeight: '600', letterSpacing: '1.2px', textTransform: 'uppercase' } }, 'The hat has decided')),
      el('h1', { style: { fontSize: '52px', lineHeight: '1.05' } }, h.name + '!'),
      el('p', { class: 'body', style: { fontSize: '17px', lineHeight: '1.6', margin: '0' } }, 'Not what you hoped for? The hat takes your choice into account. Pick a different house below if you like.'),
      el('div', { class: 'houses' }, houseBtns),
      el('div', { class: 'card', style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        el('label', { for: 'name', style: { fontWeight: '600' } }, 'Choose a name'),
        name,
        el('div', { class: 'muted', style: { fontSize: '13px', lineHeight: '1.5' } }, 'No email needed. Do not use your real full name. Your account lives in this browser, so do not clear site data.'),
        el('label', { class: 'check', for: 'age' }, age, el('span', {}, 'I am 13 or older and I accept the ', el('a', { href: 'rules.html', target: '_blank' }, 'room rules'), ' and the ', el('a', { href: 'privacy.html', target: '_blank' }, 'privacy note'), '.')),
        err, el('div', {}, go)));
    name.focus();
  }
  intro();
})();
