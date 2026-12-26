'use strict';
const $ = id => document.getElementById(id);
const el = (tag, text = '', props = {}) => Object.assign(document.createElement(tag), { textContent: text }, props);
const MODS = ['chat', 'research', 'study', 'exercise', 'progress', 'wiki', 'docs'];
let onRoute = () => {};
const pref = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('fos.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fos.' + k, JSON.stringify(v)); } catch {} }
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let toastT;
function toast(msg) {
  $('toast').textContent = msg;
  clearTimeout(toastT);
  toastT = setTimeout(() => $('toast').textContent = '', 2200);
}

/* ---------- IndexedDB (memory fallback) ---------- */
const DB_VERSION = 2;
const STORES = { wikiCache: 'key', progress: 'id', docs: 'id', meta: 'k', entries: 'id' };
const mem = Object.fromEntries(Object.keys(STORES).map(s => [s, new Map(pref.get('db.' + s, []).map(v => [v[STORES[s]], v]))]));
const opening = new Promise(resolve => {
  const fail = () => { toast('IndexedDB unavailable. Saving to localStorage instead.'); resolve(null); };
  try {
    const req = indexedDB.open('frolanthanis', DB_VERSION);
    req.onupgradeneeded = () => {
      // Schema v1. For later versions, branch on event.oldVersion and keep old stores.
      for (const [name, keyPath] of Object.entries(STORES))
        if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath });
    };
    req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); resolve(req.result); };
    req.onerror = fail;
    req.onblocked = () => toast('Close other tabs to finish the upgrade');
  } catch { fail(); }
});
async function run(store, mode, fn) {
  const d = await opening;
  return new Promise((ok, no) => {
    const tx = d.transaction(store, mode), r = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(r.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
const keep = s => pref.set('db.' + s, [...mem[s].values()]);
const db = {
  async get(s, k) { return await opening ? run(s, 'readonly', o => o.get(k)) : mem[s].get(k); },
  async all(s) { return await opening ? run(s, 'readonly', o => o.getAll()) : [...mem[s].values()]; },
  async put(s, v) { return await opening ? run(s, 'readwrite', o => o.put(v)) : (mem[s].set(v[STORES[s]], v), keep(s)); },
  async del(s, k) { return await opening ? run(s, 'readwrite', o => o.delete(k)) : (mem[s].delete(k), keep(s)); }
};
const today = () => 'act:' + new Date().toLocaleDateString('en-CA');
let actQueue = Promise.resolve();
function activity() {
  actQueue = actQueue.then(async () => {
    const k = today(), row = await db.get('meta', k);
    await db.put('meta', { k, v: (row?.v || 0) + 1 });
    await renderGoals();
  });
  return actQueue;
}

/* ---------- Router ---------- */
const current = () => MODS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'chat';
const go = m => { if (current() === m) route(); else location.hash = m; };
function route() {
  const m = current();
  MODS.forEach(id => $(id).hidden = id !== m);
  $(m).classList.remove('glitch'); void $(m).offsetWidth; $(m).classList.add('glitch');
  document.querySelectorAll('[data-mod]').forEach(b => b.toggleAttribute('aria-current', false));
  document.querySelectorAll(`[data-mod="${m}"]`).forEach(b => b.setAttribute('aria-current', 'page'));
  openMenu(false);
  if ($('drawer').open) $('drawer').close();
  onRoute(m);
}
document.querySelectorAll('.mods').forEach(nav => MODS.forEach(m => {
  const b = el('button', m.toUpperCase());
  b.dataset.mod = m;
  b.onclick = () => go(m);
  nav.append(b);
}));
window.addEventListener('hashchange', route);

/* ---------- Floating switcher ---------- */
const fab = $('fab');
let locked = false, drag = null, lastTap = 0, tapT;
const place = y => fab.style.top = Math.min(85, Math.max(12, y)) + '%';
place(pref.get('fabY', 50));
function openMenu(on) { $('menu').hidden = !on; fab.setAttribute('aria-expanded', on); }
function lock(on) { locked = on; fab.setAttribute('aria-pressed', on); openMenu(on); }
fab.onpointerdown = e => { drag = { y: e.clientY, moved: false }; fab.setPointerCapture(e.pointerId); };
fab.onpointermove = e => {
  if (!drag) return;
  if (Math.abs(e.clientY - drag.y) > 8) drag.moved = true;
  if (drag.moved) { openMenu(false); place(e.clientY / innerHeight * 100); }
};
fab.onpointercancel = () => drag = null;
fab.onpointerup = () => {
  if (!drag) return;
  const moved = drag.moved; drag = null;
  if (moved) return pref.set('fabY', parseFloat(fab.style.top));
  clearTimeout(tapT);
  if (Date.now() - lastTap < 320) { lastTap = 0; return lock(!locked); }
  lastTap = Date.now();
  tapT = setTimeout(() => locked ? openMenu($('menu').hidden) : go(MODS[(MODS.indexOf(current()) + 1) % MODS.length]), 320);
};
fab.onclick = e => { if (e.detail === 0) lock(!locked); }; // keyboard
document.addEventListener('pointerdown', e => { if (!e.target.closest('#fab,#menu')) openMenu(false); });
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault(); fab.hidden = false; lock(true); $('menu').querySelector('button').focus();
  } else if (e.key === 'Escape') lock(false);
});

/* ---------- Settings ---------- */
function setSwitcher(on) { pref.set('switcher', on); fab.hidden = !on; if (!on) lock(false); $('swT').setAttribute('aria-pressed', on); }
function setFx(on) { pref.set('fx', on); document.body.classList.toggle('fx', on); $('fxT').setAttribute('aria-pressed', on); }
setSwitcher(pref.get('switcher', true));
setFx(pref.get('fx', true));
$('swT').onclick = () => setSwitcher(fab.hidden);
$('fxT').onclick = () => setFx(!document.body.classList.contains('fx'));
$('drawerBtn').onclick = async () => {
  $('drawer').showModal(); $('drawerBtn').setAttribute('aria-expanded', true);
  const e = await navigator.storage?.estimate?.();
  $('quota').textContent = e ? `Storage: ${(e.usage / 1048576).toFixed(2)} MB of about ${(e.quota / 1048576).toFixed(0)} MB` : 'Storage estimate unavailable.';
};
$('drawer').onclose = () => $('drawerBtn').setAttribute('aria-expanded', false);
$('how').onclick = () => $('howTo').showModal();

/* ---------- Wiki ---------- */
const WP = 'https://en.wikipedia.org';
let article = null, seq = 0;
async function getJSON(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout?.(10000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const signalLost = () => { $('status').textContent = '[SIGNAL LOST — READING LOCAL CACHE]'; };
const signalBack = () => { $('status').textContent = 'FROLANTHANIS_OS // NODE_ACTIVE'; };
window.addEventListener('offline', signalLost);
window.addEventListener('online', signalBack);
function listResults(titles) {
  $('results').replaceChildren(...titles.map(t => el('button', t, { onclick: () => openArticle(t) })));
}
function showArticle(a) {
  article = a;
  $('article').replaceChildren(el('h1', a.title), el('p', a.summary), ...a.body.split(/\n{2,}/).filter(Boolean).map(p => el('p', p)),
    el('a', 'Source: Wikipedia (CC BY-SA)', { href: a.url, target: '_blank', rel: 'noopener noreferrer' }));
  $('insert').disabled = false;
}
async function openArticle(title) {
  const id = ++seq;
  let a;
  try {
    const t = encodeURIComponent(title);
    const s = await getJSON(`${WP}/api/rest_v1/page/summary/${t}`);
    const x = await getJSON(`${WP}/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&origin=*&titles=${t}`);
    a = { key: s.title, title: s.title, summary: s.extract || '', body: Object.values(x.query.pages)[0].extract || '', url: s.content_urls.desktop.page, at: Date.now() };
    await db.put('wikiCache', a);
    signalBack();
  } catch {
    a = await db.get('wikiCache', title);
    signalLost();
  }
  if (id !== seq) return;
  if (!a) return toast('Entry not available or not cached');
  showArticle(a);
}
async function searchWiki(q) {
  let titles;
  try {
    const d = await getJSON(`${WP}/w/api.php?action=query&list=search&srlimit=6&format=json&origin=*&srsearch=${encodeURIComponent(q)}`);
    titles = d.query.search.map(r => r.title);
    signalBack();
  } catch {
    titles = (await db.all('wikiCache')).map(a => a.title).filter(t => t.toLowerCase().includes(q.toLowerCase()));
    signalLost();
  }
  listResults(titles);
  if (titles.length) await openArticle(titles[0]);
  return titles;
}
$('wikiForm').onsubmit = e => { e.preventDefault(); const q = $('q').value.trim(); if (q) searchWiki(q).then(r => r.length || toast('No matches')); };
$('insert').onclick = async () => {
  const a = article;
  await ready;
  const src = el('p', 'Source: ');
  src.append(el('a', a.url, { href: a.url }));
  $('ed').append(el('h2', a.title), el('p', a.summary), src);
  edited(); await save(); toast('Inserted into ' + doc.title);
};

/* ---------- Progress ---------- */
let editing = null;
const blocks = r => '█'.repeat(Math.round(r * 20)) + '░'.repeat(20 - Math.round(r * 20));
const clamp = (n, lo) => Math.min(100, Math.max(lo, Number(n) || lo));
const statusFor = g => g.pct >= g.target ? 'COMPLETE' : g.pct > 0 ? 'ACTIVE' : 'UNSTARTED';
async function renderGoals() {
  const goals = await db.all('progress');
  const ratio = goals.length ? goals.reduce((s, g) => s + Math.min(1, g.pct / g.target), 0) / goals.length : 0;
  const count = (await db.get('meta', today()))?.v || 0;
  $('bar').textContent = `OVERALL ${Math.round(ratio * 100)}%\n[${blocks(ratio)}]\nACTIVITY TODAY: ${count}`;
  $('goals').replaceChildren(...goals.map(g => {
    const li = el('li', '', { className: g.status });
    const btn = (label, fn) => el('button', label, { onclick: fn });
    const row = el('div', '', { className: 'row' });
    row.append(
      btn('+10%', async () => { g.pct = Math.min(100, g.pct + 10); g.status = statusFor(g); await db.put('progress', g); activity(); }),
      btn('Edit', () => {
        editing = g.id; $('gTitle').value = g.title; $('gTag').value = g.tag; $('gTarget').value = g.target; $('gPct').value = g.pct; $('gStatus').value = g.status;
        $('gSave').textContent = 'Save goal'; $('gTitle').focus();
      }),
      btn('Delete', async () => { if (confirm(`Delete "${g.title}"?`)) { await db.del('progress', g.id); if (editing === g.id) $('goalForm').reset(); activity(); } }));
    li.append(el('b', g.title), el('div', `${g.tag || 'untagged'} | ${g.status} | ${g.pct}% of ${g.target}%`), el('div', blocks(Math.min(1, g.pct / g.target))), row);
    return li;
  }));
  if (!goals.length) $('goals').append(el('li', 'No goals yet. Add one above.'));
}
async function saveGoal(g) { await db.put('progress', g); await activity(); }
$('goalForm').onsubmit = async e => {
  e.preventDefault();
  const g = { id: editing || uid(), title: $('gTitle').value.trim(), tag: $('gTag').value.trim(), target: clamp($('gTarget').value, 1), pct: clamp($('gPct').value, 0), status: $('gStatus').value };
  if (!g.title) return;
  await saveGoal(g); e.target.reset(); toast('Goal saved');
};
$('goalForm').onreset = () => { editing = null; $('gSave').textContent = 'Add goal'; };

/* ---------- Docs ---------- */
const ed = $('ed');
let doc, dirty = false, saveT;
const ALLOWED = ['H1','H2','H3','P','DIV','BR','B','STRONG','I','EM','UL','OL','LI','BLOCKQUOTE','A','SPAN'];
function clean(html) {
  const out = document.createElement('div');
  const walk = (from, to) => from.childNodes.forEach(n => {
    if (n.nodeType === 3) return to.append(n.textContent);
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|IFRAME|OBJECT|TEMPLATE)$/i.test(n.tagName)) return;
    if (!ALLOWED.includes(n.tagName)) return walk(n, to);
    const c = document.createElement(n.tagName);
    if (n.tagName === 'A' && /^https?:/i.test(n.getAttribute('href') || '')) c.href = n.getAttribute('href');
    walk(n, c); to.append(c);
  });
  walk(new DOMParser().parseFromString(String(html), 'text/html').body, out);
  return out.innerHTML;
}
function counts() {
  const t = ed.innerText.trim();
  $('count').textContent = `${(t.match(/\S+/g) || []).length} words / ${[...t].length} chars`;
}
function edited() { dirty = true; counts(); clearTimeout(saveT); saveT = setTimeout(save, 600); }
async function save() {
  clearTimeout(saveT);
  if (!dirty || !doc) return;
  dirty = false; doc.html = ed.innerHTML; doc.updated = Date.now();
  await db.put('docs', doc);
}
async function listDocs() {
  const all = (await db.all('docs')).sort((a, b) => b.updated - a.updated);
  $('docList').replaceChildren(...all.map(d => el('option', d.title, { value: d.id })));
  if (doc) $('docList').value = doc.id;
  return all;
}
async function openDoc(d) {
  await save();
  doc = d; ed.innerHTML = clean(d.html); $('docTitle').value = d.title; counts();
  await db.put('meta', { k: 'lastDoc', v: d.id });
  await listDocs();
}
async function createDoc(title = 'Untitled', html = '') {
  await save();
  const d = { id: uid(), title, html: clean(html), updated: Date.now() };
  await db.put('docs', d); await openDoc(d); await activity();
}
ed.oninput = edited;
ed.onpaste = e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); };
$('docTitle').oninput = e => { doc.title = e.target.value || 'Untitled'; $('docList').selectedOptions[0].textContent = doc.title; edited(); };
$('docList').onchange = async e => { await save(); openDoc(await db.get('docs', e.target.value)); };
$('newDoc').onclick = () => createDoc();
$('delDoc').onclick = async () => {
  if (!confirm(`Delete "${doc.title}"?`)) return;
  clearTimeout(saveT); dirty = false;
  await db.del('docs', doc.id); doc = null;
  const rest = await listDocs();
  rest[0] ? await openDoc(rest[0]) : await createDoc();
};
const blockName = () => String(document.queryCommandValue('formatBlock')).toLowerCase();
$('tools').onpointerdown = e => e.preventDefault(); // keep the selection
$('tools').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const sel = getSelection();
  if (!sel.rangeCount || !ed.contains(sel.anchorNode)) ed.focus();
  const cmd = (c, v) => document.execCommand(c, false, v);
  if (b.dataset.c) cmd(b.dataset.c);
  else if (b.dataset.b) cmd('formatBlock', blockName() === b.dataset.b ? 'p' : b.dataset.b);
  else {
    cmd('removeFormat'); cmd('unlink');
    if (document.queryCommandState('insertUnorderedList')) cmd('insertUnorderedList');
    if (blockName() === 'blockquote') cmd('outdent');
    cmd('formatBlock', 'p');
  }
  edited();
};
document.addEventListener('selectionchange', () => {
  if (ed.contains(getSelection().anchorNode))
    $('tools').querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', document.queryCommandState(b.dataset.c)));
});
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  el('a', '', { href: url, download: name.replace(/[\\/:*?"<>|]+/g, '_') }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Exported ' + name);
}
$('exHtml').onclick = () => {
  const title = el('title', doc.title).outerHTML;
  download(doc.title + '.html', `<!doctype html><meta charset="utf-8">${title}<body style="max-width:45rem;margin:auto;padding:1rem;font-family:serif">${ed.innerHTML}`, 'text/html');
};
$('exJson').onclick = async () => { await save(); download(doc.title + '.json', JSON.stringify({ docs: [doc] }, null, 2), 'application/json'); };
async function exportAll() {
  await save();
  const data = { app: 'FrolanthanisOS', schema: DB_VERSION };
  for (const s of Object.keys(STORES)) data[s] = await db.all(s);
  download('frolanthanis-backup.json', JSON.stringify(data), 'application/json');
}
$('exAll').onclick = exportAll;
$('imp').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    const docs = data.docs || [];
    const goals = data.progress || [];
    if (!docs.length && !goals.length && !data.wikiCache?.length && !data.entries?.length) throw 0;
    // Docs are added as copies and existing goals are kept, so nothing is overwritten.
    for (const d of docs) await db.put('docs', { id: uid(), title: String(d.title || 'Imported'), html: clean(d.html || ''), updated: Date.now() });
    for (const g of goals) if (g.id && !await db.get('progress', g.id)) {
      const n = { id: String(g.id), title: String(g.title), tag: String(g.tag || ''), target: clamp(g.target, 1), pct: clamp(g.pct, 0) };
      n.status = ['UNSTARTED','ACTIVE','COMPLETE'].includes(g.status) ? g.status : statusFor(n);
      await db.put('progress', n);
    }
    for (const a of data.wikiCache || []) if (/^https:\/\/en\.wikipedia\.org\//.test(a.url)) await db.put('wikiCache', a);
    for (const x of data.entries || []) if (x.id && ['research','study','exercise','card'].includes(x.mode) && !await db.get('entries', x.id)) await db.put('entries', x);
    await listDocs(); await activity(); toast('Import complete');
  } catch { toast('Import failed: not a valid backup'); }
};
$('print').onclick = () => window.print();
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);

const ready = (async () => {
  const all = await listDocs(), last = (await db.get('meta', 'lastDoc'))?.v;
  const d = all.find(x => x.id === last) || all[0];
  d ? await openDoc(d) : await createDoc();
  await renderGoals();
  listResults((await db.all('wikiCache')).sort((a, b) => b.at - a.at).slice(0, 8).map(a => a.title));
})();
function boot() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const lines = ['FROLANTHANIS_OS v1.0', 'memory check ........ ok', 'mounting archive .... ok', 'something answered .. ignored', 'NODE_ACTIVE'];
  let i = 0;
  const done = () => { clearInterval(t); $('boot').hidden = true; removeEventListener('keydown', key, true); };
  const key = e => { e.preventDefault(); done(); };
  const t = setInterval(() => i < lines.length ? $('bootText').textContent += lines[i++] + '\n' : done(), 300);
  $('boot').hidden = false; $('boot').onclick = done; addEventListener('keydown', key, true);
}
boot(); route();
if (!navigator.onLine) signalLost();

let installEvt;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('install').hidden = false; });
$('install').onclick = async () => { await installEvt?.prompt(); installEvt = null; $('install').hidden = true; };

if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost','127.0.0.1','[::1]'].includes(location.hostname))) {
  let asked = false;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = worker => {
      $('update').hidden = false;
      $('reload').onclick = async () => { await save(); asked = true; worker.postMessage('skip'); };
    };
    if (reg.waiting) offer(reg.waiting);
    reg.onupdatefound = () => {
      const w = reg.installing;
      w.onstatechange = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); };
    };
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
}
