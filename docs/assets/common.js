// Ortak: sunucu adresi, hesap, binalar, küçük yardımcılar
(function (g) {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const API = local ? location.origin : 'https://owlpost.bakbinick.workers.dev';
  const WS = API.replace(/^http/, 'ws');
  const NEKO = 'https://chromewebstore.google.com/detail/pggapfaakjffefgmdlioapcllechjbhl';
  const HOUSES = {
    G: { name: 'Gryffindor', color: '#C0453A' }, S: { name: 'Slytherin', color: '#3E8E5E' },
    R: { name: 'Ravenclaw', color: '#4A72C4' }, H: { name: 'Hufflepuff', color: '#D9B23C' }
  };
  const store = {
    get(k, d) { try { const v = localStorage.getItem('opc_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('opc_' + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem('opc_' + k); } catch (e) {} }
  };
  async function call(path, body) {
    const r = await fetch(API + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    let j = {}; try { j = await r.json(); } catch (e) {}
    j.status = r.status; return j;
  }
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : String(k));
    return e;
  }
  function toast(msg) {
    const t = el('div', { class: 'toast', role: 'status' }, msg);
    document.body.append(t); setTimeout(() => t.remove(), 2600);
  }
  // 0 = hiç izlemedi … 8 = final; kitap okuduysa 99
  function level() { const p = store.get('progress', { ep: 0, books: false }); return p.books ? 99 : (p.ep || 0); }
  function spLabel(sp) { return sp >= 99 ? 'Book spoiler' : sp === 2 ? 'Spoiler for episodes 1–2' : 'Spoiler for episode ' + sp; }
  if ('serviceWorker' in navigator && !local) navigator.serviceWorker.register('sw.js').catch(() => {});
  g.OPC = { API, WS, NEKO, HOUSES, store, call, el, toast, level, spLabel };
})(window);
