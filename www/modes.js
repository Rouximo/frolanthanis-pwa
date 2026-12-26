'use strict';
const DAY = 864e5;
const entries = async mode => (await db.all('entries')).filter(e => !mode || e.mode === mode).sort((a, b) => b.ts - a.ts);
const addEntry = async e => { await db.put('entries', { id: uid(), ts: Date.now(), ...e }); await activity(); };
const clock = ms => [ms / 60000, ms / 1000 % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
const describe = e => e.mode === 'research' ? `${e.topic}: ${e.note}` : e.mode === 'study' ? `${e.tag} drill, ${e.correct}/${e.total} correct` : `${e.name}, ${e.sets}×${e.reps}, RPE ${e.rpe}`;
const row = e => {
  const li = el('li', `${new Date(e.ts).toLocaleString()} · ${describe(e)} · ${Math.round(e.minutes * 10) / 10} min `);
  li.append(el('button', 'Delete', { onclick: async () => { if (confirm('Delete this entry?')) { await db.del('entries', e.id); show(); } } }));
  return li;
};

/* Rendering on route change */
async function show() {
  const v = current();
  if (v === 'research') await renderResearch();
  if (v === 'exercise') $('xList').replaceChildren(...(await entries('exercise')).slice(0, 10).map(row));
  if (v === 'progress') await renderProgress();
}
onRoute = show;

/* Chat: local replies first, optional API */
let chat = pref.get('chat', []);
const bubble = m => { $('log').append(el('div', m.t, { className: m.me ? 'me' : '' })); $('log').scrollTop = $('log').scrollHeight; };
const say = (t, me = false) => { const m = { t, me }; chat = [...chat, m].slice(-100); pref.set('chat', chat); bubble(m); };
const HELP = 'Try:\nnote <topic>: <finding>\ndrill physics (or chemistry, biology)\nlog pushups 3x12 5min rpe7\ngoal <title>\nwiki <search>\nstats\nresearch, study, exercise, progress, wiki, docs';
async function local(line) {
  await ready;
  const low = line.toLowerCase();
  let m;
  if ((m = line.match(/^note\s+([^:]+):\s*(.+)/is))) { await addEntry({ mode: 'research', topic: m[1].trim(), source: '', note: m[2], minutes: 10 }); return 'Note saved under ' + m[1].trim() + ' (counted as 10 min).'; }
  if ((m = low.match(/^log\s+(.+?)\s+(\d+)\s*x\s*(\d+)(?:\s+(\d+(?:\.\d+)?)\s*min)?(?:\s+rpe\s*(\d+))?$/))) {
    await addEntry({ mode: 'exercise', name: m[1], sets: +m[2], reps: +m[3], minutes: +(m[4] || 0), rpe: Math.min(10, +(m[5] || 5)) });
    return `Logged ${m[1]}.` + (m[4] ? '' : ' Add "5min" next time so it shows in the time graphs.');
  }
  if ((m = low.match(/^drill\s*(physics|chemistry|biology)?$/))) { $('subject').value = m[1] ? m[1][0].toUpperCase() + m[1].slice(1) : 'All'; go('study'); $('drill').click(); return 'Drill started in Study.'; }
  if ((m = line.match(/^goal\s+(.+)/i))) { await saveGoal({ id: uid(), title: m[1], tag: '', target: 100, pct: 0, status: 'UNSTARTED' }); return 'Goal added: ' + m[1]; }
  if ((m = line.match(/^wiki\s+(.+)/i))) { go('wiki'); $('q').value = m[1]; const r = await searchWiki(m[1]); return r.length ? 'Found: ' + r.join(', ') : 'No matches online or in saved entries.'; }
  if (MODS.includes(low)) { go(low); return 'Opened ' + low + '.'; }
  if (low === 'stats') { const a = await entries(); return KINDS.map(k => `${k}: ${a.filter(e => e.mode === k).length} entries`).join('\n'); }
  return low === 'help' ? HELP : null;
}
async function send(line) {
  say(line, true);
  try {
    let reply = await local(line);
    const url = $('api').value.trim();
    if (reply === null && url && navigator.onLine) {
      try {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: line, history: chat.slice(-10) }), signal: AbortSignal.timeout?.(8000) });
        if (r.ok) reply = (await r.json()).reply;
      } catch { toast('API unreachable, answered locally'); }
    }
    say(typeof reply === 'string' ? reply : 'I can’t answer open questions on my own. Type help to see what I can do, or add a chat API in Settings.');
  } catch { say('That didn’t save. Try again.'); }
}
$('composer').onsubmit = e => { e.preventDefault(); const t = $('msg').value.trim(); if (t) { $('msg').value = ''; send(t); } };
$('msg').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('composer').requestSubmit(); } };
$('clearChat').onclick = () => { if (confirm('Clear chat history?')) { chat = []; pref.set('chat', chat); $('log').replaceChildren(); } };
$('chips').append(...['help', 'drill physics', 'research', 'exercise', 'progress', 'stats'].map(c => el('button', c, { onclick: () => send(c) })));
chat.length ? chat.forEach(bubble) : say('Hi. I work offline.\n' + HELP);

/* Research */
const formData = f => Object.fromEntries(new FormData(f));
$('rForm').onsubmit = async e => {
  e.preventDefault(); const f = formData(e.target);
  await addEntry({ mode: 'research', ...f, minutes: +f.minutes || 0 });
  e.target.elements.note.value = ''; toast('Note saved'); renderResearch();
};
$('breakBtn').onclick = () => {
  const t = $('rForm').elements.topic.value.trim();
  if (!t) return toast('Enter a topic first');
  $('breakdown').replaceChildren(...['What exactly does this mean? Define the key terms', 'What is already known, and from which source', 'What evidence supports it', 'What argues against it or limits it', 'Where is it applied, and what is still open'].map(q => el('li', `${q}: ${t}`)));
};
async function renderResearch() {
  const groups = {};
  (await entries('research')).forEach(e => (groups[e.topic] ||= []).push(e));
  $('synth').replaceChildren(...Object.entries(groups).map(([topic, notes]) => {
    const src = [...new Set(notes.map(n => n.source).filter(Boolean))];
    const md = `# ${topic}\n\n## Findings\n${notes.map(n => '- ' + n.note).join('\n')}\n\n## Sources\n${src.map(s => '- ' + s).join('\n') || '- none recorded'}\n`;
    const card = el('article', md);
    const d = el('details'); d.append(el('summary', 'Manage notes'), ...notes.map(row));
    card.append(el('button', 'Export summary', { onclick: () => download(topic + '.md', md, 'text/markdown') }), d);
    return card;
  }));
}

/* Study */
const CARDS = [
  ['Physics', 'What is the SI unit of electric flux?', 'N m² C⁻¹, equivalent to V m'],
  ['Physics', 'Why does a transformer not work on steady DC?', 'The flux does not change, so no emf is induced in the secondary'],
  ['Physics', 'State the lens maker’s formula (thin lens in air).', '1/f = (n − 1)(1/R₁ − 1/R₂)'],
  ['Chemistry', 'What is the unit of the rate constant for a first-order reaction?', 's⁻¹'],
  ['Chemistry', 'Which intermediate forms in an SN1 reaction?', 'A carbocation'],
  ['Chemistry', 'State Raoult’s law for a volatile component.', 'p₁ = x₁ p₁°'],
  ['Biology', 'Which enzyme joins Okazaki fragments?', 'DNA ligase'],
  ['Biology', 'What is the usual ploidy of angiosperm endosperm?', 'Triploid (3n)'],
  ['Biology', 'Where does fertilisation normally occur in humans?', 'Ampullary-isthmic junction of the fallopian tube']
].map(([tag, q, a]) => ({ tag, q, a }));
let session = null;
const buttons = (reveal, grade) => { $('reveal').hidden = !reveal; $('right').hidden = $('wrong').hidden = !grade; };
function nextCard() {
  if (!session.queue.length) session.queue = [...session.deck].sort(() => Math.random() - .5);
  session.card = session.queue.pop();
  $('card').textContent = `${session.card.tag}: ${session.card.q}`; buttons(true, false);
}
$('drill').onclick = async () => {
  if (session) return toast('Finish the current drill first');
  const tag = $('subject').value;
  const deck = [...CARDS, ...await entries('card')].filter(c => tag === 'All' || c.tag === tag);
  session = { tag, deck, queue: [], start: Date.now(), correct: 0, total: 0 };
  $('finish').disabled = false; nextCard();
};
$('reveal').onclick = () => { $('card').textContent += `\n→ ${session.card.a}`; buttons(false, true); };
const grade = ok => { session.total++; session.correct += ok; nextCard(); };
$('right').onclick = () => grade(1); $('wrong').onclick = () => grade(0);
$('finish').onclick = async () => {
  const { tag, start, correct, total } = session; session = null;
  $('finish').disabled = true; buttons(false, false); $('sTime').textContent = '00:00';
  $('card').textContent = total ? `Logged: ${correct} of ${total} correct (${Math.round(correct / total * 100)}%).` : 'No cards graded, so nothing was logged.';
  if (total) await addEntry({ mode: 'study', tag, correct, total, minutes: (Date.now() - start) / 60000 });
};
$('cForm').onsubmit = async e => { e.preventDefault(); await db.put('entries', { id: uid(), ts: Date.now(), mode: 'card', ...formData(e.target) }); e.target.reset(); toast('Card added'); };

/* Exercise */
let xStart = 0;
$('xToggle').onclick = () => {
  if (xStart) { $('xForm').elements.minutes.value = ((Date.now() - xStart) / 60000).toFixed(1); xStart = 0; }
  else xStart = Date.now();
  $('xToggle').textContent = xStart ? 'Stop timer' : 'Start timer';
};
setInterval(() => { if (session) $('sTime').textContent = clock(Date.now() - session.start); if (xStart) $('xTime').textContent = clock(Date.now() - xStart); }, 500);
$('xForm').onsubmit = async e => {
  e.preventDefault(); const f = formData(e.target);
  await addEntry({ mode: 'exercise', name: f.name, sets: +f.sets, reps: +f.reps, minutes: +f.minutes, rpe: +f.rpe });
  toast('Workout logged'); show();
};

/* Progress */
async function renderProgress() {
  const all = (await entries()).filter(e => KINDS.includes(e.mode));
  const today0 = new Date().setHours(0, 0, 0, 0);
  const oldest = all.length ? new Date(all[all.length - 1].ts).setHours(0, 0, 0, 0) : today0;
  const days = +$('range').value || Math.max(1, Math.round((today0 - oldest) / DAY) + 1);
  const d0 = new Date(today0); d0.setDate(d0.getDate() - days + 1);
  const from = d0.getTime(), list = all.filter(e => e.ts >= from);
  const totals = { research: 0, study: 0, exercise: 0 };
  list.forEach(e => totals[e.mode] += e.minutes || 0);
  const study = list.filter(e => e.mode === 'study');
  const asked = study.reduce((s, e) => s + e.total, 0), right = study.reduce((s, e) => s + e.correct, 0);
  const active = new Set(list.map(e => new Date(e.ts).toDateString())).size;
  const pct = (v, t) => Math.min(100, t ? v / t * 100 : 0);
  const step = Math.max(1, Math.ceil(days / 7)), count = Math.ceil(days / step);
  const buckets = Array.from({ length: count }, (_, i) => {
    const d = new Date(from); d.setDate(d.getDate() + i * step);
    return { label: `${d.getDate()}/${d.getMonth() + 1}`, research: 0, study: 0, exercise: 0 };
  });
  list.forEach(e => { const i = Math.floor(Math.round((new Date(e.ts).setHours(0, 0, 0, 0) - from) / DAY) / step); if (buckets[i]) buckets[i][e.mode] += e.minutes || 0; });
  const goals = await db.all('progress');
  const done = goals.length ? Math.round(goals.reduce((s, g) => s + Math.min(1, g.pct / g.target), 0) / goals.length * 100) : 0;
  $('summary').textContent = `${list.length} entries, ${Math.round(totals.research + totals.study + totals.exercise)} minutes, ${active} of ${days} days active. Study accuracy: ${asked ? Math.round(right / asked * 100) + '%' : 'no drills yet'}.`;
  $('charts').innerHTML = radar([
    ['Research', pct(list.filter(e => e.mode === 'research').length, days)],
    ['Study', pct(totals.study, 30 * days)],
    ['Exercise', pct(totals.exercise, 20 * days)],
    ['Accuracy', pct(right, asked)],
    ['Consistency', pct(active, days)]
  ]) + bars(buckets) + donut(totals, goals.length ? `Goals ${done}%` : 'No goals');
  $('timeline').replaceChildren(...list.slice(0, 50).map(row));
}
$('range').onchange = renderProgress;
$('charts').onclick = e => { const t = e.target.closest('[data-t]'); if (t) $('readout').textContent = t.dataset.t; };

/* Settings */
$('api').value = pref.get('api', '');
$('api').onchange = e => pref.set('api', e.target.value.trim());
ready.then(show);
