{
const $ = (id) => document.getElementById(id);
const all = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
// Phases in order. A job's history is always kept in this order; its last entry is the phase it is in now.
const P = { V: ['Saved', '#DDE2EA', '#17253D'], A: ['Applied', '#BCCBE4', '#17253D'], T: ['Online assessment', '#86C5CC', '#17253D'], S: ['Screening', '#7FA3E0', '#17253D'], I: ['Interview', '#2F55B8', '#FFFFFF'], O: ['Offer', '#5A2A8C', '#FFFFFF'], Y: ['Accepted', '#1B7A50', '#FFFFFF'], R: ['Rejected', '#B4500F', '#FFFFFF'], N: ['No response', '#5F6B7C', '#FFFFFF'] };
const K = Object.keys(P), rank = (k) => K.indexOf(k), DAY = 864e5;
const paint = (k) => `background:${P[k][1]};color:${P[k][2]}`;
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => iso(new Date());
const utc = (s) => Date.parse(s + 'T00:00:00Z');
const okDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(utc(s));
const nice = (s) => { const far = Math.abs(utc(today()) - utc(s)) > 330 * DAY; return new Date(utc(s)).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC', ...(far ? { year: 'numeric' } : {}) }); };
const tidy = (h) => [...h].sort((a, b) => rank(a.k) - rank(b.k));
const cur = (j) => j.h[j.h.length - 1];
const has = (j, k) => j.h.some((x) => x.k === k);
const dateOf = (j, k) => (j.h.find((x) => x.k === k) || {}).d || '';
const latest = (j) => j.h.reduce((m, x) => (x.d > m ? x.d : m), '');
const closed = (j) => 'YR'.includes(cur(j).k); // No response (N) also ends a job, but it can still move on if the company replies
const base = (j) => (cur(j).k === 'N' && j.h.length > 1 ? j.h[j.h.length - 2] : cur(j));

let db = null, jobs = [], S = { view: 'board', sel: null, f: 'all', mode: 'now', sort: 'last', sem: 'all', q: '', n: 100 }, more = {}, editing = null;
try { const s = JSON.parse(localStorage.getItem('jt-demo') || '{}'); if (s.sort) S.sort = s.sort; if (s.sem) S.sem = s.sem; } catch {}
const keep = () => { try { localStorage.setItem('jt-demo', JSON.stringify({ sort: S.sort, sem: S.sem })); } catch {} };
const find = (id) => jobs.find((j) => j.id === id);

/* ---------- saving: one write at a time per job ---------- */
const chain = {};
const write = (id, fn) => {
  const p = (chain[id] || Promise.resolve()).then(() => fn(db.doc('jobs/' + id)));
  chain[id] = p.catch(() => {});
  return p.catch((e) => { toast(e && e.code === 'quota_exceeded' ? 'Storage is full, so that change was not saved.' : "That change wasn't saved. Save a backup, then reload the page."); throw e; });
};
const patch = (id, data) => { const j = find(id); if (j) Object.assign(j, data); draw(); return write(id, (r) => r.update(data)); };
const setH = (id, h) => patch(id, { h: tidy(h) }).catch(() => {});

// Semesters go by the date applied (or saved, if not applied yet): Spring Jan-Apr, Summer May-Aug, Fall Sep-Dec.
const semOf = (d) => d.slice(0, 4) + '-' + Math.floor((+d.slice(5, 7) - 1) / 4);
const semName = (s) => ['Spring', 'Summer', 'Fall'][s.slice(5)] + ' ' + s.slice(0, 4);
const okSem = (x) => /^\d{4}-[012]$/.test(x);
const autoSem = (j) => semOf(dateOf(j, 'A') || j.h[0].d);
const jobSem = (j) => (okSem(j.sem) ? j.sem : autoSem(j)); // a semester picked on the job wins over its date
let added = []; // semesters created by hand, kept in settings/semesters
const sems = () => [...new Set([semOf(today()), ...added, ...jobs.map(jobSem), ...(okSem(S.sem) ? [S.sem] : [])])].sort().reverse();
const pool = () => (S.sem === 'all' ? jobs : jobs.filter((j) => jobSem(j) === S.sem));
function drawSem() {
  const h = '<option value="all">All semesters</option>' + sems().map((x) => `<option value="${x}">${semName(x)}</option>`).join('') + '<option value="new">Add a semester…</option>';
  if (drawSem.was !== h) $('sem').innerHTML = drawSem.was = h;
  $('sem').value = S.sem;
}
$('sem').addEventListener('change', () => { if ($('sem').value === 'new') { $('sem').value = S.sem; openSem(); return; } S.sem = $('sem').value; S.n = 100; more = {}; keep(); all('.cards').forEach((c) => { c.scrollTop = 0; }); if ($('shell').hidden) return; if (S.sel && !pool().some((j) => j.id === S.sel)) select(null); draw(); });

function drawAdded() {
  const l = added.filter((x) => !jobs.some((j) => jobSem(j) === x)).sort().reverse();
  $('addedbox').hidden = !l.length;
  $('added').innerHTML = l.map((x) => `<li><span>${semName(x)}</span><button type="button" class="t" data-unsem="${x}" aria-label="Remove ${semName(x)}">Remove</button></li>`).join('');
}
function openSem() {
  if ($('add').disabled) return;
  const next = semOf(iso(new Date(new Date().getFullYear(), new Date().getMonth() + 4, 1)));
  $('s-term').value = next.slice(5); $('s-year').value = next.slice(0, 4); drawAdded(); $('semdlg').showModal(); $('s-term').focus();
}
const saveSems = (l) => {
  const was = added; added = [...new Set(l)].sort(); drawSem(); drawAdded();
  return db.doc('settings/semesters').set({ list: added }).catch((e) => { added = was; drawSem(); drawAdded(); toast("That semester change wasn't saved. Save a backup, then reload the page."); throw e; });
};
$('semform').addEventListener('submit', (e) => {
  e.preventDefault(); const x = $('s-year').value + '-' + $('s-term').value; if (!okSem(x)) return;
  const go = () => { S.sem = x; S.n = 100; S.f = 'all'; keep(); $('semdlg').close(); select(null); draw(); };
  if (sems().includes(x)) { go(); return; }
  saveSems([...added, x]).then(() => toast(`Added ${semName(x)}.`), () => { if (S.sem === x) { S.sem = 'all'; keep(); draw(); } }); go();
});
$('semcancel').onclick = () => $('semdlg').close();
$('added').addEventListener('click', (e) => { const x = e.target.dataset.unsem; if (!x) return; if (S.sem === x) { S.sem = 'all'; keep(); } saveSems(added.filter((y) => y !== x)).catch(() => {}); draw(); });

let toastT, undoFn;
function toast(msg, undo) {
  $('toast').firstElementChild.textContent = msg; undoFn = undo; $('toast').lastElementChild.hidden = !undo;
  $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, 7000);
}
$('toast').lastElementChild.onclick = () => { $('toast').hidden = true; undoFn && undoFn(); };

function moveTo(id, k, d = today()) {
  const j = find(id); if (!j) return; const before = j.h, noN = before.filter((x) => x.k !== 'N');
  if (has(j, k)) { if (cur(j).k === 'N' && base(j).k === k) { setH(id, noN); toast(`Moved ${j.co} back to ${P[k][0]}.`, () => setH(id, before)); } return; }
  setH(id, [...(rank(k) > rank(base(j).k) ? noN : before), { k, d }]);
  toast((rank(k) > rank(cur({ h: before }).k) ? 'Moved ' : 'Updated ') + j.co + ': ' + P[k][0] + ', ' + nice(d) + (S.view === 'board' && hide.includes(k) ? '. That column is hidden.' : '.'), () => setH(id, before));
}

// One search shared by Board and List: every word must appear in the company, role or notes.
const words = () => S.q.toLowerCase().split(/\s+/).filter(Boolean);
const hits = (j, w) => { const t = (j.co + ' ' + j.role + ' ' + (j.note || '')).toLowerCase(); return w.every((x) => t.includes(x)); };

/* ---------- list ---------- */
$('heads').innerHTML = '<th scope="col">Job</th>' + 'VATSIO'.split('').map((k) => `<th scope="col">${P[k][0]}</th>`).join('') + '<th scope="col">Outcome</th>';
function drawList() {
  const jobs = pool();
  const inF = (j, k) => (S.mode === 'now' ? cur(j).k === k : has(j, k));
  $('filters').innerHTML = ['all', ...K].map((k) => `<button type="button" class="b" data-f="${k}" aria-pressed="${S.f === k}">${k === 'all' ? 'All' : P[k][0]} <span>${k === 'all' ? jobs.length : jobs.filter((j) => inF(j, k)).length}</span></button>`).join('');
  all('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === S.mode));
  $('sort').value = S.sort;
  const q = words();
  const by = { last: (a, b) => latest(b).localeCompare(latest(a)), applied: (a, b) => dateOf(b, 'A').localeCompare(dateOf(a, 'A')), phase: (a, b) => { const f = (j) => (cur(j).k === 'N' ? -2 : cur(j).k === 'R' ? -1 : rank(cur(j).k)); return f(b) - f(a) || latest(b).localeCompare(latest(a)); }, co: () => 0 }[S.sort];
  const list = jobs.filter((j) => (S.f === 'all' || inF(j, S.f)) && hits(j, q))
    .sort((a, b) => by(a, b) || a.co.localeCompare(b.co, undefined, { sensitivity: 'base' }) || a.role.localeCompare(b.role));
  const cell = (j, k) => { const d = dateOf(j, k); if (!d) return ''; const t = ('YRN'.includes(k) ? P[k][0] + ' ' : '') + nice(d); return cur(j).k === k ? `<span class="d now" style="${paint(k)}">${t}</span>` : `<span class="d">${t}</span>`; };
  const focus = document.activeElement && document.activeElement.closest('#rows') ? document.activeElement.dataset.open : null;
  $('rows').innerHTML = list.slice(0, S.n).map((j) => `<tr class="${j.id === S.sel ? 'on' : ''}"><th scope="row"><button type="button" class="job" data-open="${esc(j.id)}" title="${esc(j.role)}"><b>${esc(j.co)}</b>${(j.note || '').trim() ? '<span class="tag">Note</span>' : ''}<i>${esc(j.role)}</i></button></th>${'VATSIO'.split('').map((k) => `<td>${cell(j, k)}</td>`).join('')}<td>${cell(j, 'Y') || cell(j, 'R') || cell(j, 'N')}</td></tr>`).join('');
  if (focus) all('[data-open]', $('rows')).find((b) => b.dataset.open === focus)?.focus();
  $('none').hidden = list.length > 0;
  $('none').textContent = !jobs.length ? (S.sem === 'all' ? 'No applications yet.' : `No applications in ${semName(S.sem)}.`) + ' Choose "Add application" to start.' : q.length ? 'No applications match your search.' : S.mode === 'now' ? `Nothing is in ${P[S.f]?.[0]} right now. Choose "Ever reached" to see applications that passed through it.` : `No application has reached ${P[S.f]?.[0]} yet.`;
  $('count').textContent = list.length ? `Showing ${Math.min(S.n, list.length)} of ${list.length}. The filled date is the phase each job is in now.` : '';
  $('more').hidden = list.length <= S.n;
}

/* ---------- board ---------- */
const nextOf = (j) => (closed(j) ? [] : K.filter((k) => !has(j, k) && rank(k) > rank(base(j).k)));
let hide = []; // board columns switched off, kept in settings/board
function drawCols() {
  $('colbtn').hidden = S.view !== 'board' || $('shell').hidden; if ($('colbtn').hidden) openCols(false);
  $('colbtn').textContent = hide.length ? `Columns (${K.length - hide.length} of ${K.length})` : 'Columns';
  const focus = document.activeElement?.dataset?.colon, l = pool();
  $('colmenu').innerHTML = K.map((k) => `<label><input type="checkbox" data-colon="${k}"${hide.includes(k) ? '' : ' checked'}><i style="background:${P[k][1]}"></i>${P[k][0]}<span>${l.filter((j) => cur(j).k === k).length}</span></label>`).join('') + (hide.length ? '<button type="button" class="t" id="colall">Show all</button>' : '');
  if (focus) $('colmenu').querySelector(`[data-colon="${focus}"]`)?.focus();
}
function openCols(on) {
  $('colmenu').hidden = !on; $('colbtn').setAttribute('aria-expanded', on); if (!on) return;
  const b = $('colbtn').getBoundingClientRect(); $('colmenu').style.top = b.bottom + 6 + 'px'; $('colmenu').style.left = Math.max(8, Math.min(b.left, innerWidth - 256)) + 'px';
}
let hideT; const setHide = (l) => { hide = l; drawBoard(); clearTimeout(hideT); hideT = setTimeout(() => db.doc('settings/board').set({ hide }).catch(() => toast("Your column choice wasn't saved. Save a backup, then reload the page.")), 400); };
$('colbtn').onclick = () => openCols($('colmenu').hidden);
$('colmenu').addEventListener('change', (e) => { const k = e.target.dataset.colon; setHide(e.target.checked ? hide.filter((x) => x !== k) : [...hide, k]); });
$('colmenu').addEventListener('click', (e) => { if (e.target.id === 'colall') { setHide([]); $('colbtn').focus(); } });
document.addEventListener('pointerdown', (e) => { if (!$('colmenu').hidden && !e.target.closest('#colmenu,#colbtn')) openCols(false); });
function fitBoard() { // columns fill the window and scroll on their own
  const top = $('cols').getBoundingClientRect().top + scrollY, bar = $('cols').parentElement; $('cols').style.setProperty('--bh', Math.max(340, innerHeight - top - 14 - (bar.offsetHeight - bar.clientHeight)) + 'px');
}
$('cols').addEventListener('scroll', (e) => { // load more cards near the end of a column
  const c = e.target; if (!c.classList?.contains('cards') || c.scrollTop + c.clientHeight < c.scrollHeight - 400) return;
  const b = c.querySelector('[data-more]'); if (b) { more[b.dataset.more] = (more[b.dataset.more] || 20) + 50; drawBoard(); }
}, true);
function drawBoard() {
  const w = words(), jobs = pool().filter((j) => hits(j, w)), at = Object.fromEntries(all('.col').map((c) => [c.dataset.col, c.lastElementChild.scrollTop]));
  drawCols(); const shown = K.filter((k) => !hide.includes(k)); $('cols').style.gridTemplateColumns = `repeat(${shown.length || 1},minmax(168px,${shown.length > 4 ? '1fr' : '340px'}))`;
  $('cols').innerHTML = shown.length ? '' : '<p class="empty">Every column is turned off. Use the Columns menu to show some.</p>';
  if (shown.length) $('cols').innerHTML = shown.map((k) => {
    const l = jobs.filter((j) => cur(j).k === k).sort((a, b) => cur(b).d.localeCompare(cur(a).d) || a.co.localeCompare(b.co)), n = more[k] || 20;
    return `<section class="col" data-col="${k}" aria-label="${P[k][0]}"><h2 style="${paint(k)}"><span>${P[k][0]}</span><span>${l.length}</span></h2><div class="cards">` + (l.length ? '' : `<p class="empty">${w.length ? 'No matches here.' : `Nothing in ${P[k][0]} right now.`}</p>`) +
      l.slice(0, n).map((j) => `<article class="card" draggable="${!closed(j)}" data-id="${esc(j.id)}"><button type="button" class="open" data-open="${esc(j.id)}" title="${esc(j.role)}"><b>${esc(j.co)}</b><span>${esc(j.role)}</span></button><div class="cf"><span>${nice(cur(j).d)}</span>${closed(j) ? '' : `<select data-move="${esc(j.id)}" aria-label="Move ${esc(j.co)} to another phase"><option value="">Move to…</option>${nextOf(j).map((x) => `<option value="${x}">${P[x][0]}</option>`).join('')}</select>`}</div></article>`).join('') +
      (l.length > n ? `<button type="button" class="b" data-more="${k}">Show ${Math.min(50, l.length - n)} more</button>` : '') + '</div></section>';
  }).join('');
  const away = jobs.filter((j) => hide.includes(cur(j).k)).length;
  $('bfound').textContent = !w.length ? '' : (jobs.length ? `${jobs.length} ${jobs.length === 1 ? 'match' : 'matches'}` : 'No matches' + (S.sem === 'all' ? '' : ` in ${semName(S.sem)}`)) + (away ? `, ${away} in hidden columns` : '');
  fitBoard(); all('.col').forEach((c) => { c.lastElementChild.scrollTop = at[c.dataset.col] || 0; });
}
let drag = null;
$('cols').addEventListener('dragstart', (e) => { const c = e.target.closest?.('.card'); if (!c) return; drag = c.dataset.id; e.dataTransfer.setData('text/plain', drag); e.dataTransfer.effectAllowed = 'move'; });
$('cols').addEventListener('dragover', (e) => { const c = e.target.closest('.col'); if (!drag || !c) return; e.preventDefault(); all('.col.over').forEach((x) => x !== c && x.classList.remove('over')); c.classList.add('over'); });
$('cols').addEventListener('dragend', () => { drag = null; all('.col.over').forEach((x) => x.classList.remove('over')); });
$('cols').addEventListener('drop', (e) => {
  const c = e.target.closest('.col'), j = find(drag); if (!c || !j) return; e.preventDefault(); drag = null; c.classList.remove('over');
  const k = c.dataset.col; if (k === cur(j).k) return;
  if (rank(k) < rank(base(j).k)) return toast('To move back, open the job and remove its later phase.');
  moveTo(j.id, k);
});
$('cols').addEventListener('change', (e) => { const id = e.target.dataset.move; if (id && e.target.value) moveTo(id, e.target.value); });

/* ---------- insights: flow graph ---------- */
// Each phase has its own lane. A band leaves its source, moves to the target's lane in the first gap, then runs flat,
// so bands only cross right after a source. pos holds blocks moved by hand: { phase: [x as a share of the width, y] }.
let pos = {}, flowAp = [], geo = {}, grab = null, posT;
const FN = { ...Object.fromEntries(K.map((k) => [k, P[k][0]])), W: 'No reply yet', X: 'In progress' };
const FC = { ...Object.fromEntries(K.map((k) => [k, P[k][1]])), W: '#8896AB', X: '#7FA3E0' };
function drawFlow(ap) {
  flowAp = ap; const N = ap.length, F = {}, f = (a, b) => F[a + b] || 0;
  for (const j of ap) {
    const p = ['A', ...'TSIO'.split('').filter((k) => has(j, k))], c = cur(j).k; p.push('YRN'.includes(c) ? c : c === 'A' ? 'W' : 'X');
    for (let i = 1; i < p.length; i++) F[p[i - 1] + p[i]] = f(p[i - 1], p[i]) + 1;
  }
  const src = ['A', ...'TSIO'.split('').filter((k) => ap.some((j) => has(j, k)))], tot = (b) => src.reduce((n, a) => n + f(a, b), 0);
  const lanes = ['Y', 'O', 'I', 'S', 'T', 'X', 'R', 'N', 'W'].filter(tot), all9 = ['A', ...lanes];
  const W = Math.max(620, $('flow').clientWidth), NW = 16, th = (n) => (n ? Math.max((n * 310) / N, 4) : 0), xe = W - 150, step = xe / src.length;
  const X = {}, Y = {}, H = {}; let y = 30;
  for (const k of all9) H[k] = Math.max(lanes.reduce((n, b) => n + th(f(k, b)), 0), src.reduce((n, a) => n + th(f(a, k)), 0));
  for (const k of lanes) { X[k] = src.includes(k) ? step * src.indexOf(k) : xe; Y[k] = y; y += H[k] + 38; }
  X.A = 0; Y.A = Math.max(30, y - 38 - H.A);
  for (const k of all9) if (pos[k]) { X[k] = Math.min(W - NW, Math.max(0, pos[k][0] * W)); Y[k] = Math.max(24, pos[k][1]); }
  const HT = Math.max(...all9.map((k) => Y[k] + H[k] + (k === 'A' ? 14 : 0))) + 14, seg = {}, mid = (k) => Y[k] + H[k] / 2;
  for (const a of src) { let o = Y[a]; for (const b of lanes.filter((b) => f(a, b)).sort((p, q) => Y[p] - Y[q])) { seg[a + b] = [o]; o += th(f(a, b)); } }
  for (const b of lanes) {
    const from = src.filter((a) => f(a, b)), above = from.filter((a) => mid(a) < mid(b)).sort((p, q) => X[q] - X[p]), below = from.filter((a) => !above.includes(a)).sort((p, q) => X[p] - X[q]);
    let o = Y[b]; for (const a of [...above, ...below]) { seg[a + b][1] = o; o += th(f(a, b)); }
  }
  const bands = Object.entries(seg).sort((p, q) => F[q[0]] - F[p[0]]).map(([e, [a, b]]) => {
    const t = th(F[e]), x0 = X[e[0]] + NW, x1 = X[e[1]], xm = x1 - x0 < 60 ? x1 : Math.min(x1, x0 + Math.max(60, step - NW - 14)), c = x1 - x0 < 60 ? 60 : (xm - x0) / 2;
    return `<path d="M${x0} ${a}C${x0 + c} ${a} ${xm - c} ${b} ${xm} ${b}H${x1}V${b + t}H${xm}C${xm - c} ${b + t} ${x0 + c} ${a + t} ${x0} ${a + t}Z" fill="${FC[e[1]]}"><title>${FN[e[0]]} to ${FN[e[1]]}: ${F[e]}</title></path>`;
  }).join('');
  const nodes = all9.map((k) => {
    const n = k === 'A' ? N : tot(k), end = !src.includes(k), tx = end ? X[k] + NW + 9 : k === 'A' || k === src[1] || X[k] < 130 ? X[k] : X[k] + NW, ty = end ? mid(k) + 5 : k === 'A' ? Y[k] + H[k] + 20 : Y[k] - 9, flip = end && X[k] > W - 130;
    return `<g class="nd" data-nd="${k}" tabindex="0" role="group" aria-label="${n} ${FN[k]}. Drag, or use the arrow keys, to move."><rect x="${X[k] - 8}" y="${Y[k] - 6}" width="${NW + 16}" height="${H[k] + 12}" fill="transparent"/><rect class="nb" x="${X[k]}" y="${Y[k]}" width="${NW}" height="${H[k]}" fill="${FC[k]}"/><text x="${flip ? X[k] - 9 : tx}" y="${ty}" text-anchor="${flip || (!end && tx !== X[k]) ? 'end' : 'start'}"><tspan font-weight="700">${n}</tspan> ${FN[k]}</text></g>`;
  }).join('');
  geo = { X, Y, W };
  const had = document.activeElement?.dataset?.nd;
  $('flow').innerHTML = `<svg width="${W}" height="${grab ? Math.max(HT, grab.h) : HT}" role="group" aria-label="${esc(N + ' applied. ' + lanes.map((k) => tot(k) + ' ' + FN[k]).join(', '))}"><g class="bands">${bands}</g>${nodes}</svg>`;
  if (had) $('flow').querySelector(`[data-nd="${had}"]`)?.focus({ preventScroll: true });
  $('flowreset').hidden = !Object.keys(pos).length;
}
const savePos = () => { clearTimeout(posT); posT = setTimeout(() => { db?.doc('settings/flow').set({ pos }).catch(() => toast("The graph layout wasn't saved. Save a backup, then reload the page.")); }, 500); };
$('flow').addEventListener('pointerdown', (e) => {
  const g = e.target.closest('.nd'); if (!g || e.button) return; e.preventDefault(); const k = g.dataset.nd; g.focus({ preventScroll: true });
  grab = { k, dx: e.clientX - geo.X[k], dy: e.clientY - geo.Y[k], h: +$('flow').firstChild.getAttribute('height'), moved: false, id: e.pointerId }; $('flow').classList.add('moving');
});
addEventListener('pointermove', (e) => {
  if (!grab || e.pointerId !== grab.id) return; const x = e.clientX - grab.dx, y = e.clientY - grab.dy;
  if (!grab.moved && Math.hypot(x - geo.X[grab.k], y - geo.Y[grab.k]) < 4) return;
  grab.moved = true; pos = { ...pos, [grab.k]: [Math.min(geo.W - 16, Math.max(0, x)) / geo.W, Math.min(1200, Math.max(24, y))] };
  if (!grab.raf) grab.raf = requestAnimationFrame(() => { if (grab) grab.raf = 0; drawFlow(flowAp); });
});
const drop = (e) => { if (!grab || e.pointerId !== grab.id) return; const m = grab.moved; grab = null; $('flow').classList.remove('moving'); if (m) { drawFlow(flowAp); savePos(); } };
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
$('flow').addEventListener('keydown', (e) => {
  const k = e.target.dataset?.nd, d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (!k || !d) return; e.preventDefault();
  pos = { ...pos, [k]: [Math.min(geo.W - 16, Math.max(0, geo.X[k] + d[0])) / geo.W, Math.min(1200, Math.max(24, geo.Y[k] + d[1]))] }; drawFlow(flowAp); savePos();
});
$('flowreset').onclick = () => { const was = pos; pos = {}; drawFlow(flowAp); savePos(); toast('Graph layout reset.', () => { pos = was; if (S.view === 'insights') drawFlow(flowAp); savePos(); }); };

/* ---------- insights ---------- */
function drawInsights() {
  const jobs = pool();
  const ap = jobs.filter((j) => j.h.some((x) => x.k !== 'V')), N = ap.length;
  $('flowh').textContent = N ? `Where your ${N} ${S.sem === 'all' ? '' : semName(S.sem) + ' '}applications went` : 'Your applications will show up here';
  if (!N) { $('flow').innerHTML = ''; $('flowreset').hidden = true; $('weeks').innerHTML = ''; drawCats([]); $('weekp').textContent = 'Add an application to see this chart.'; return; }
  drawFlow(ap);
  drawCats(ap);
  const mon = (s) => { const t = utc(s); return t - ((new Date(t).getUTCDay() + 6) % 7) * DAY; }, wk = {};
  const dated = ap.filter((j) => dateOf(j, 'A'));
  for (const j of dated) { const w = mon(dateOf(j, 'A')), c = cur(j).k; (wk[w] ||= { P: 0, R: 0, N: 0, W: 0 })[c === 'R' || c === 'N' ? c : c === 'A' ? 'W' : 'P']++; }
  const keys = Object.keys(wk).map(Number), last = Math.max(...keys), from = Math.min(...keys.filter((w) => w > last - 20 * 7 * DAY)), ws = [];
  if (!keys.length) { $('weeks').innerHTML = ''; $('weekp').textContent = 'No applied dates yet.'; return; }
  for (let w = from; w <= last; w += 7 * DAY) ws.push(w);
  const sum = (c) => (c ? c.P + c.R + c.N + c.W : 0), mx = Math.max(...ws.map((w) => sum(wk[w]))), old = keys.filter((w) => w < from).reduce((s, w) => s + sum(wk[w]), 0);
  $('weekp').textContent = 'Colored by where each application stands now.' + (old ? ` ${old} older ${old === 1 ? 'application is' : 'applications are'} not shown.` : '');
  $('weeks').innerHTML = ws.map((w) => { const c = wk[w] || { P: 0, R: 0, N: 0, W: 0 }, s = (n, x) => (n ? `<span style="height:${(n * 255) / mx}px;background:${x}"></span>` : ''); return `<div class="wk"><b>${sum(c) || ''}</b>${s(c.P, '#2F55B8')}${s(c.R, '#B4500F')}${s(c.N, '#5F6B7C')}${s(c.W, '#9FB4D6')}<small>${nice(new Date(w).toISOString().slice(0, 10))}</small></div>`; }).join('');
}

// Role types are guessed from the title unless one is picked on the job.
const CATS = ['Software development', 'QA and testing', 'IT and support', 'Data and AI', 'Security', 'Embedded and hardware', 'Business and operations', 'Other'];
const guessCat = (role) => {
  const t = role.toLowerCase(), dev = /software|developer|programmer|full.?stack|back.?end|front.?end/.test(t);
  if (/cyber|security|privacy|cryptograph/.test(t)) return 'Security';
  if (/firmware|embedded|hardware|electrical|\bdsp\b|vehicle control|lab technician/.test(t)) return 'Embedded and hardware';
  if (/\bqa\b|quality|\btest|sdet|validation|verification/.test(t)) return 'QA and testing';
  if (/\bdata\b|\bai\b|machine learning|deep learning|analytics/.test(t)) return 'Data and AI';
  if (!dev && /\bit\b|service desk|help ?desk|support|deskside|technician|administrator|infrastructure|network|telecom|digital technolog|customer applications/.test(t)) return 'IT and support';
  if (dev || /engineer|devops|cloud|\bweb|development|comput/.test(t)) return 'Software development';
  return /growth|people team|human resources|consultant|capital markets|marketing|communications|business|finance/.test(t) ? 'Business and operations' : 'Other';
};
const catOf = (j) => (CATS.includes(j.cat) ? j.cat : guessCat(j.role));
let by = 'cat', openG = null;
function drawCats(ap) {
  all('[data-by]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.by === by));
  const G = new Map(), place = (l) => (/remote/i.test(l) ? 'Remote' : l.trim() || 'No location');
  for (const j of ap) { const n = by === 'cat' ? catOf(j) : by === 'loc' ? place(j.loc || '') : j.co, k = by === 'co' ? coKey(j.co) : n.toLowerCase(), g = G.get(k) || { n, k, l: [], t: 0, f: 0, r: 0 }; g.t++; g.l.push(j); if (j.h.some((x) => 'TSIOY'.includes(x.k))) g.f++; else if (has(j, 'R')) g.r++; G.set(k, g); }
  const every = [...G.values()].sort((a, b) => b.t - a.t || a.n.localeCompare(b.n)), l = (by === 'co' ? every.filter((g) => g.t > 1) : every).slice(0, 12), rest = every.length - l.length;
  $('cats').innerHTML = l.map((g) => `<div class="cat"><button type="button" class="grp" data-grp="${esc(g.k)}" aria-expanded="${openG === g.k}">${esc(g.n)}</button><div class="bar" aria-hidden="true"><span style="width:${(g.f / g.t) * 100}%;background:#2F55B8"></span><span style="width:${(g.r / g.t) * 100}%;background:#B4500F"></span></div><span>${g.f} of ${g.t} got further (${Math.round((g.f / g.t) * 100)}%)</span></div>${openG === g.k ? `<ul class="inside">${g.l.sort((a, b) => a.co.localeCompare(b.co)).map((j) => `<li><button type="button" class="job" data-open="${esc(j.id)}"><b>${esc(j.co)}</b><br><span class="soft">${esc(j.role)}</span></button>${by === 'cat' ? `<select class="field" data-cat="${esc(j.id)}" aria-label="Role type for ${esc(j.co)}"><option value="">Guess: ${guessCat(j.role)}</option>${CATS.map((c) => `<option${j.cat === c ? ' selected' : ''}>${c}</option>`).join('')}</select>` : `<span class="soft">${P[cur(j).k][0]}</span>`}</li>`).join('')}</ul>` : ''}`).join('') || '<p class="soft">Nothing to compare yet.</p>';
  $('catp').textContent = by === 'cat' ? 'Role types are guessed from job titles. Select a role type to see its jobs and correct any that are wrong.' : rest ? (by === 'co' ? `Shows the companies you applied to most. ${rest} more ${rest === 1 ? 'is' : 'are'} not shown.` : `${rest} more ${rest === 1 ? 'location is' : 'locations are'} not shown.`) : '';
}

const drawCatsNow = () => drawCats(pool().filter((j) => j.h.some((x) => x.k !== 'V')));
$('cats').addEventListener('change', (e) => { const id = e.target.dataset.cat, j = find(id); if (!j) return; const was = j.cat || '', cat = e.target.value; patch(id, { cat }).catch(() => {}); toast(`${j.co} is now under ${catOf({ ...j, cat })}.`, () => patch(id, { cat: was }).catch(() => {})); });

/* ---------- duplicates ---------- */
const flat = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const coKey = (c) => flat(c).replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9& ]+/g, ' ').replace(/\b(inc|ltd|limited|corp|corporation|co|company|llc|technology|technologies|solutions|systems|group)\b/g, ' ').replace(/\s+/g, ' ').trim() || flat(c).trim();
const jobNo = (t) => (t.match(/^\s*(\d{5,})\s*-/) || [])[1];
const roleKey = (t) => flat(t).replace(/^\s*\d{5,}\s*-\s*/, '').replace(/co-op/g, 'coop').replace(/[^a-z0-9+#]+/g, ' ').trim();
const sameCo = (a, b) => { a = coKey(a); b = coKey(b); return a === b || (Math.min(a.length, b.length) > 4 && (a.startsWith(b) || b.startsWith(a))); };
const dupes = (co, role, id) => { const no = jobNo(role), rk = roleKey(role); return jobs.filter((j) => { if (j.id === id) return false; const n = jobNo(j.role); return no && n ? no === n : rk && rk === roleKey(j.role) && sameCo(co, j.co); }); };
function checkDupe() {
  const co = $('f-co').value.trim(), role = $('f-role').value.trim(), l = role ? dupes(co, role, editing) : [], n = editing || co.length < 2 ? 0 : jobs.filter((j) => coKey(j.co) === coKey(co)).length;
  $('dupe').hidden = !l.length && !n; $('dupe').classList.toggle('warn', !!l.length);
  $('dupe').textContent = l.length ? 'You may already have this one: ' + l.slice(0, 3).map((j) => `${j.co}, ${j.role} (${P[cur(j).k][0]}, ${nice(cur(j).d)})`).join('; ') + '.' : n ? `You have ${n} other ${n === 1 ? 'application' : 'applications'} at this company.` : '';
  if (!editing) $('save').textContent = l.length ? 'Add anyway' : 'Add application';
}
$('f-co').addEventListener('input', checkDupe); $('f-role').addEventListener('input', checkDupe);

/* ---------- close quiet applications ---------- */
let ticked = new Set(), busy = false;
const quiet = () => { const lim = utc(today()) - $('q-days').value * DAY; return pool().filter((j) => cur(j).k === 'A' && utc(cur(j).d) < lim).sort((a, b) => cur(a).d.localeCompare(cur(b).d) || a.co.localeCompare(b.co)); };
const tally = () => { const l = quiet(), n = l.filter((j) => ticked.has(j.id)).length; $('q-all').checked = n > 0 && n === l.length; $('q-all').indeterminate = n > 0 && n < l.length; $('q-go').disabled = !n || busy; if (!busy) $('q-go').textContent = n ? `Mark ${n} as No response` : 'Mark as No response'; };
function drawQuiet() {
  const l = quiet(); $('q-n').textContent = l.length ? `Select all ${l.length}` : ''; $('q-allbox').hidden = !l.length;
  $('q-list').innerHTML = l.map((j) => `<label><input type="checkbox" id="qj-${esc(j.id)}" value="${esc(j.id)}"${ticked.has(j.id) ? ' checked' : ''}><span><b>${esc(j.co)}</b><br><span class="soft">${esc(j.role)}</span></span><span class="soft">${nice(cur(j).d)}</span></label>`).join('') || '<p class="soft" style="padding:14px 0">No applications are that old.</p>'; tally();
}
$('quiet').onclick = () => { ticked = new Set(); drawQuiet(); $('qdlg').showModal(); };
$('q-days').addEventListener('change', () => { ticked = new Set(); drawQuiet(); });
$('q-list').addEventListener('change', (e) => { e.target.checked ? ticked.add(e.target.value) : ticked.delete(e.target.value); tally(); });
$('q-all').addEventListener('change', () => { ticked = new Set($('q-all').checked ? quiet().map((j) => j.id) : []); drawQuiet(); });
$('q-cancel').onclick = () => $('qdlg').close();
const nap = (ms) => new Promise((f) => setTimeout(f, ms));
// One at a time, slowing down if the store asks for it. Returns the ones that saved.
async function saveMany(list, tick) {
  const ok = [];
  for (const [id, h] of list) for (let t = 0; t < 4; t++) {
    try { await db.doc('jobs/' + id).update({ h }); ok.push(id); tick && tick(ok.length); break; }
    catch (e) { if (t === 3 || !['resource_exhausted', 'unavailable'].includes(e?.code)) return ok; await nap(1500 * (t + 1)); }
  }
  return ok;
}
$('q-go').onclick = async () => {
  const l = quiet().filter((j) => ticked.has(j.id)), was = new Map(l.map((j) => [j.id, j.h])); if (!l.length || busy) return; busy = true; $('q-go').disabled = true;
  const ok = await saveMany(l.map((j) => [j.id, tidy([...j.h, { k: 'N', d: today() }])]), (n) => { $('q-go').textContent = `Saving ${n} of ${l.length}…`; });
  busy = false; $('qdlg').close();
  toast(ok.length === l.length ? `Marked ${ok.length} as No response.` : `Marked ${ok.length} of ${l.length}. The rest weren't saved, so try those again.`, ok.length ? async () => { toast('Undoing…'); const b = await saveMany(ok.map((id) => [id, was.get(id)])); toast(b.length === ok.length ? 'Undone.' : `Undid ${b.length} of ${ok.length}.`); } : null);
};

/* ---------- details panel ---------- */
let sig = '', noteT, noteFor = null, delT;
function flushNote() {
  clearTimeout(noteT); if (!noteFor) return; const id = noteFor, note = $('note').value; noteFor = null;
  const j = find(id); if (!j || (j.note || '') === note) { $('noted').textContent = ''; return; }
  j.note = note; $('noted').textContent = 'Saving…';
  write(id, (r) => r.update({ note })).then(() => { if (S.sel === id && !noteFor) $('noted').textContent = 'Saved'; drawView(); }, () => { if (S.sel === id) $('noted').textContent = 'Not saved'; });
}
$('note').addEventListener('input', () => { noteFor = S.sel; $('noted').textContent = ''; clearTimeout(noteT); noteT = setTimeout(flushNote, 800); });
$('note').addEventListener('blur', flushNote);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushNote(); });
function select(id) {
  const from = S.sel;
  flushNote(); S.sel = id; sig = ''; $('noted').textContent = ''; const j = find(id); $('note').value = j ? j.note || '' : '';
  all('#rows tr').forEach((r) => r.classList.toggle('on', r.querySelector('[data-open]').dataset.open === id)); drawSide(); if (!j && from) all('[data-open]').find((x) => x.dataset.open === from && x.offsetParent)?.focus(); if (j) { $('side').scrollTop = 0; $('side').focus(); }
}
function drawSide() {
  const j = find(S.sel); if (S.sel && !j) S.sel = null;
  $('side').hidden = !j; $('shell').classList.toggle('open', !!j); document.querySelector('header').inert = document.querySelector('main').inert = !!j; if (!j) { sig = ''; return; }
  if (!noteFor && document.activeElement !== $('note') && $('note').value !== (j.note || '')) $('note').value = j.note || '';
  const now = JSON.stringify([j.id, j.co, j.role, j.loc, j.type, j.pay, j.due, j.url, j.h, j.sem, j.cat]); if (now === sig) return; sig = now;
  resetDel();
  const link = /^https:\/\//i.test(j.url || '') ? `<a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">Open posting</a>` : esc(j.url);
  const facts = [['Semester', semName(jobSem(j))], ['Role type', catOf(j)], ['Job type', esc(j.type)], ['Location', esc(j.loc)], ['Pay', esc(j.pay)], ['Deadline', j.due ? nice(j.due) : ''], ['Link', link]].filter((x) => x[1]);
  const later = nextOf(j), skipped = K.filter((k) => !has(j, k) && rank(k) < rank(base(j).k));
  const opts = (k) => K.filter((x) => x === k || (!has(j, x) && !('YRN'.includes(x) && 'YRN'.includes(cur(j).k) && !'YRN'.includes(k)))).map((x) => `<option value="${x}"${x === k ? ' selected' : ''}>${P[x][0]}</option>`).join('');
  const btns = (l) => `<div class="row">${l.map((k) => `<button type="button" class="b" data-to="${k}">${P[k][0]}</button>`).join('')}</div>`;
  const was = $('when')?.value;
  $('info').innerHTML = `<div class="hd"><div class="top"><h1>${esc(j.co)}</h1><button type="button" class="x" id="close" aria-label="Close details">×</button></div><p>${esc(j.role)}</p><dl class="facts">${facts.map((x) => `<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join('')}</dl>${dupes(j.co, j.role, j.id).slice(0, 3).map((x) => `<p class="note">Possible duplicate: <button type="button" class="t" style="height:auto" data-open="${esc(x.id)}">${esc(x.co)}, ${P[cur(x).k][0]} ${nice(cur(x).d)}</button></p>`).join('')}</div>
<div class="ph"><h2>Phase history</h2><ol id="steps">${j.h.map((x) => `<li><i style="background:${P[x.k][1]}"></i><select class="field" data-swap="${x.k}" aria-label="Phase">${opts(x.k)}</select><input type="date" class="field" data-date="${x.k}" value="${x.d}" aria-label="${P[x.k][0]} date">${j.h.length > 1 ? `<button type="button" data-drop="${x.k}" aria-label="Remove ${P[x.k][0]}">×</button>` : '<span></span>'}</li>`).join('')}</ol>
${later.length && !closed(j) ? `<h2>Move to</h2>${btns(later)}` : ''}${skipped.length ? `<h2>Add an earlier phase</h2>${btns(skipped)}` : ''}
${(later.length && !closed(j)) || skipped.length ? `<div style="display:flex;align-items:center;gap:10px;margin-top:10px"><label for="when" class="soft" style="flex:none;font-size:14px">Date to use</label><input id="when" type="date" class="field" style="width:150px;font-size:14px" value="${okDate(was) ? was : today()}"></div>` : ''}</div>`;
}
$('info').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const j = find(S.sel); if (!j) return;
  if (b.id === 'close') select(null);
  else if (b.dataset.to) { const v = $('when').value; $('when').value = today(); moveTo(j.id, b.dataset.to, okDate(v) ? v : today()); }
  else if (b.dataset.drop) { const before = j.h, k = b.dataset.drop; setH(j.id, before.filter((x) => x.k !== k)); toast(`Removed ${P[k][0]} from ${j.co}.`, () => setH(j.id, before)); }
});
$('info').addEventListener('change', (e) => {
  const j = find(S.sel), t = e.target; if (!j) return;
  if (t.dataset.swap) { const before = j.h; setH(j.id, before.map((x) => (x.k === t.dataset.swap ? { k: t.value, d: x.d } : x))); toast(`Changed ${P[t.dataset.swap][0]} to ${P[t.value][0]}. The date stays the same.`, () => setH(j.id, before)); }
});
// Dates save when the field is left, so typing a year doesn't save half-typed dates.
$('info').addEventListener('focusout', (e) => { const k = e.target.dataset.date, j = find(S.sel); if (!k || !j) return; const v = e.target.value; if (!okDate(v) || v < '2000') { e.target.value = dateOf(j, k); return; } if (v !== dateOf(j, k)) setTimeout(() => setH(j.id, j.h.map((x) => (x.k === k ? { k, d: v } : x)))); });
function resetDel() { clearTimeout(delT); $('del').textContent = 'Delete application'; delete $('del').dataset.sure; }
$('del').onclick = () => {
  const j = find(S.sel); if (!j) return;
  if (!$('del').dataset.sure) { $('del').dataset.sure = 1; $('del').textContent = 'Delete for good?'; delT = setTimeout(resetDel, 5000); return; }
  const { id, ...data } = j; resetDel(); clearTimeout(noteT); noteFor = null; S.sel = null; jobs = jobs.filter((x) => x.id !== id); draw();
  write(id, (r) => r.delete()).then(() => toast(`Deleted ${j.co}.`, () => write(id, (r) => r.set(data)).catch(() => {})), () => {});
};
$('scrim').onclick = () => select(null);

/* ---------- add and edit ---------- */
$('radios').innerHTML = 'VATSIO'.split('').map((k) => `<label><input type="radio" name="ph" id="ph-${k}" value="${k}"${k === 'A' ? ' checked' : ''}>${P[k][0]}</label>`).join('');
const phase = () => document.querySelector('[name=ph]:checked').value;
const syncAp = () => { $('apbox').hidden = 'VA'.includes(phase()); };
$('radios').addEventListener('change', syncAp);
const FL = ['co', 'role', 'loc', 'type', 'pay', 'due', 'url', 'sem', 'cat'];
function openForm(j) {
  editing = j ? j.id : null; $('form').reset(); syncAp();
  $('f-cat').innerHTML = `<option value="">Guess from title${j ? ' (' + guessCat(j.role) + ')' : ''}</option>` + CATS.map((x) => `<option>${x}</option>`).join('');
  $('f-sem').innerHTML = `<option value="">Go by date applied${j ? ' (' + semName(autoSem(j)) + ')' : ''}</option>` + sems().map((x) => `<option value="${x}">${semName(x)}</option>`).join('');
  if (!j && S.sem !== 'all' && S.sem !== semOf(today())) $('f-sem').value = S.sem;
  $('dh').textContent = j ? 'Edit details' : 'Add application'; $('save').textContent = j ? 'Save details' : 'Add application'; $('newonly').hidden = !!j;
  if (j) FL.forEach((k) => { $('f-' + k).value = j[k] || (k === 'type' ? 'Internship' : ''); }); else $('f-date').value = today();
  checkDupe(); $('dlg').showModal(); $('f-co').focus();
}
$('add').onclick = () => openForm(null);
$('edit').onclick = () => { flushNote(); openForm(find(S.sel)); };
$('cancel').onclick = () => $('dlg').close();
$('form').addEventListener('submit', (e) => {
  e.preventDefault(); const v = Object.fromEntries(FL.map((k) => [k, $('f-' + k).value.trim()])); if (!v.co || !v.role) return;
  if (editing) { patch(editing, v).catch(() => {}); $('dlg').close(); return; }
  const k = phase(), d = okDate($('f-date').value) ? $('f-date').value : today(), h = [{ k, d }], ap = $('f-ap').value;
  if (!'VA'.includes(k) && okDate(ap)) h.push({ k: 'A', d: ap });
  const ref = db.collection('jobs').doc(), data = { ...v, note: $('f-note').value, h: tidy(h) };
  jobs.push({ id: ref.id, ...data }); $('dlg').close(); draw();
  write(ref.id, () => ref.set(data)).then(() => toast(`Added ${v.co} to ${semName(jobSem(data))}.`), () => { jobs = jobs.filter((x) => x.id !== ref.id); draw(); });
});

/* ---------- drawing and events ---------- */
function drawView() {
  drawSem(); if (S.view !== 'board') drawCols();
  for (const v of ['list', 'board', 'insights']) $('v-' + v).hidden = S.view !== v;
  all('[data-view]').forEach((b) => (b.dataset.view === S.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  size(); ({ list: drawList, board: drawBoard, insights: drawInsights })[S.view]();
}
function draw() { if (S.sel && !find(S.sel)) S.sel = null; drawView(); drawSide(); }
function size() { document.body.className = S.view === 'board' ? 'onboard' : ''; }
let rz; addEventListener('resize', () => { openCols(false); clearTimeout(rz); rz = setTimeout(() => { size(); if (S.view === 'insights') drawInsights(); else if (S.view === 'board' && !$('shell').hidden) fitBoard(); }, 120); });
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.view) { S.view = d.view; keep(); if (!$('shell').hidden) { select(null); draw(); } }
  else if (d.open) select(d.open);
  else if (d.f) { S.f = d.f; S.n = 100; drawList(); all('[data-f]').find((x) => x.dataset.f === d.f).focus(); }
  else if (d.mode) { S.mode = d.mode; S.n = 100; drawList(); }
  else if (d.by) { by = d.by; openG = null; drawCatsNow(); }
  else if (d.grp) { openG = openG === d.grp ? null : d.grp; drawCatsNow(); all('[data-grp]').find((x) => x.dataset.grp === d.grp)?.focus(); }
  else if (d.more) { more[d.more] = (more[d.more] || 20) + 50; drawBoard(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('colmenu').hidden) { openCols(false); $('colbtn').focus(); } else if (e.key === 'Escape' && S.sel && !$('dlg').open && !$('semdlg').open && !$('qdlg').open && !$('bdlg').open) select(null); });
$('q').addEventListener('input', () => { S.q = $('bq').value = $('q').value; S.n = 100; drawList(); });
$('bq').addEventListener('input', () => { S.q = $('q').value = $('bq').value; S.n = 100; more = {}; all('.cards').forEach((c) => { c.scrollTop = 0; }); drawBoard(); });
$('sort').addEventListener('change', () => { S.sort = $('sort').value; keep(); drawList(); });
$('more').onclick = () => { S.n += 100; drawList(); };

/* ---------- export ---------- */
async function setupExport() {
  const dl = await window.claude?.use?.('downloads'); if (!dl) return; $('csv').hidden = false;
  $('csv').onclick = async () => {
    const c = (s) => { s = String(s ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const rows = [['Company', 'Role', 'Location', 'Role type', 'Job type', 'Pay', 'Deadline', 'Link', 'Semester', 'Phase now', ...K.map((k) => P[k][0]), 'Notes'], ...pool().map((j) => [j.co, j.role, j.loc, catOf(j), j.type, j.pay, j.due, j.url, semName(jobSem(j)), P[cur(j).k][0], ...K.map((k) => dateOf(j, k)), j.note])];
    try { await dl.save({ filename: 'job-applications.csv', data: '\ufeff' + rows.map((r) => r.map(c).join(',')).join('\r\n') }); } catch {}
  };
}

/* ---------- backups (local version) ---------- */
const files = 'showSaveFilePicker' in window; let handle = null, state = 'off', wT; // off, on, ask (needs a click), failed
const idb = (mode, fn) => new Promise((yes, no) => { const o = indexedDB.open('jobtracker-demo', 1); o.onupgradeneeded = () => o.result.createObjectStore('kv'); o.onerror = () => no(o.error); o.onsuccess = () => { const q = fn(o.result.transaction('kv', mode).objectStore('kv')); q.onsuccess = () => { yes(q.result); o.result.close(); }; q.onerror = () => no(q.error); }; });
const getKept = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
function showBackup() {
  $('backup').textContent = state === 'on' ? 'Backup on' : state === 'ask' ? 'Resume backup' : state === 'failed' ? 'Backup stopped' : 'Back up'; $('backup').classList.toggle('due', state === 'ask' || state === 'failed');
  $('autobox').hidden = !files; $('autooff').hidden = !handle; $('autoon').hidden = state === 'on';
  $('autoon').textContent = handle ? 'Resume' : 'Choose where to keep it';
  $('autop').textContent = state === 'on' ? `Every change is also saved to "${handle.name}".` : state === 'ask' ? `Your browser needs your permission again before it can update "${handle.name}".` : state === 'failed' ? `"${handle.name}" couldn't be updated. It may have been moved or deleted.` : 'Pick a place for a backup file, such as your Documents folder. The app then updates it after every change.';
}
async function writeFile() {
  if (!handle || state === 'off' || state === 'ask') return;
  try { const w = await handle.createWritable(); await w.write(Local.text()); await w.close(); if (state !== 'on') { state = 'on'; showBackup(); } } catch { state = 'failed'; showBackup(); }
}
Local.onSave(() => { clearTimeout(wT); wT = setTimeout(writeFile, 600); });
$('backup').onclick = async () => { if (state === 'ask') { await resume(); if (state === 'on') return toast('Automatic backup is on again.'); } showBackup(); $('bdlg').showModal(); };
async function resume() { try { if ((await handle.requestPermission({ mode: 'readwrite' })) === 'granted') { state = 'on'; await writeFile(); } } catch { state = 'failed'; } showBackup(); }
$('autoon').onclick = async () => {
  if (handle) return resume();
  try { handle = await showSaveFilePicker({ suggestedName: 'job-tracker-backup.json', types: [{ description: 'Job tracker backup', accept: { 'application/json': ['.json'] } }] }); } catch { return; }
  state = 'on'; await writeFile(); idb('readwrite', (s) => s.put(handle, 'file')).catch(() => {}); showBackup();
};
$('autooff').onclick = () => { handle = null; state = 'off'; idb('readwrite', (s) => s.delete('file')).catch(() => {}); showBackup(); };
$('bsave').onclick = () => { flushNote(); setTimeout(() => { Local.download(`job-tracker-backup-${today()}.json`, Local.text(), 'application/json'); toast('Backup file saved to your downloads.'); }, 50); };
$('bload').onclick = () => $('bfile').click();
$('bfile').addEventListener('change', async () => {
  const f = $('bfile').files[0]; $('bfile').value = ''; if (!f) return; let d; try { d = JSON.parse(await f.text()); } catch {}
  if (!Local.valid(d) || !Object.values(d.jobs).every((j) => j && Array.isArray(j.h))) { $('bdlg').close(); return toast("That file isn't a job tracker backup, so nothing was changed."); }
  const before = Local.read(); d.settings ||= {}; $('bdlg').close(); select(null);
  try { Local.save(d); toast(`Loaded ${Object.keys(d.jobs).length} applications from ${f.name}.`, () => Local.save(before)); } catch { toast("That backup couldn't be loaded, so nothing was changed."); }
});
$('bempty').onclick = () => { const before = Local.read(); $('bdlg').close(); select(null); Local.save({ app: 'job-tracker', jobs: {}, settings: {} }); toast('All applications removed.', () => Local.save(before)); };
$('bclose').onclick = () => $('bdlg').close();
(async () => {
  showBackup(); if (files) try { handle = (await idb('readonly', (s) => s.get('file'))) || null; if (handle) state = (await handle.queryPermission({ mode: 'readwrite' })) === 'granted' ? 'on' : 'ask'; } catch { handle = null; }
  showBackup(); if (Local.fresh()) toast('Started with sample data. To clear it, choose Back up, then Start empty.');
})();
addEventListener('pagehide', flushNote);

/* ---------- start ---------- */
const say = (t) => { $('state').textContent = t; $('state').hidden = !t; };
async function start(old) {
  if (['list', 'board', 'insights'].includes(old?.view)) { S.view = old.view; drawView0(); }
  setupExport();
  db = (await window.claude?.use?.('db')) || null;
  if (!db) return say("Your applications can't be opened. This browser may be blocking local storage, or the saved data can't be read. Open this file in Chrome or Edge, and don't clear your browser data.");
  const slow = setTimeout(() => say($('shell').hidden ? "Your applications can't be reached yet. Still trying…" : 'This list may be out of date. Still trying to connect…'), 10000);
  let first = true;
  db.doc('settings/board').onSnapshot((d) => {
    const l = d.exists ? d.data().hide : [], h = (Array.isArray(l) ? l : []).filter((k) => P[k]); if (d.metadata?.hasPendingWrites || h.join() === hide.join()) return;
    hide = h; if (S.view === 'board' && !$('shell').hidden) drawBoard();
  }, () => {});
  db.doc('settings/flow').onSnapshot((d) => {
    if (grab) return; const q = d.exists ? d.data().pos : null, ok = {};
    for (const [k, v] of Object.entries(q || {})) if (FN[k] && Array.isArray(v) && v.every(Number.isFinite)) ok[k] = [v[0], v[1]];
    if (JSON.stringify(ok) === JSON.stringify(pos)) return; pos = ok; if (S.view === 'insights' && flowAp.length) drawFlow(flowAp);
  }, () => {});
  db.doc('settings/semesters').onSnapshot((d) => { const l = d.exists ? d.data().list : []; added = (Array.isArray(l) ? l : []).filter(okSem); if (!$('shell').hidden) drawSem(); if ($('semdlg').open) drawAdded(); }, () => {});
  db.collection('jobs').onSnapshot((snap) => {
    if (!snap.metadata.fromCache) { clearTimeout(slow); say(''); $('add').disabled = false; }
    else if (first && snap.empty) return;
    jobs = snap.docs.map((d) => { const x = d.data(); return { ...x, id: d.id, co: String(x.co ?? ''), role: String(x.role ?? ''), h: tidy((Array.isArray(x.h) ? x.h : []).filter((s) => s && P[s.k] && okDate(s.d))) }; }).filter((j) => j.h.length);
    $('shell').hidden = false; if (!snap.metadata.fromCache || jobs.length) $('state').hidden = !snap.metadata.fromCache;
    if (document.activeElement?.dataset?.move) document.activeElement.blur();
    draw();
    if (first) { first = false; if (old?.sel && find(old.sel)) { select(old.sel); if (old.note != null) { $('note').value = old.note; noteFor = old.sel; flushNote(); } } if (old?.form) { openForm(old.form.id ? find(old.form.id) : null); for (const [k, v] of Object.entries(old.form.v)) if ($(k)) { if ($(k).type === 'radio') $(k).checked = v; else $(k).value = v; } syncAp(); checkDupe(); } }
  }, () => { clearTimeout(slow); say('The connection to your saved applications was lost. Reopen this page to continue.'); $('add').disabled = true; });
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ view: S.view, sel: S.sel, note: noteFor ? $('note').value : null, form: $('dlg').open ? { id: editing, v: Object.fromEntries(all('#form input,#form select,#form textarea').map((x) => [x.id, x.type === 'radio' ? x.checked : x.value])) } : null }));
drawView0();
function drawView0() { size(); all('[data-view]').forEach((b) => (b.dataset.view === S.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'))); }
if (hot?.ready) hot.ready(start); else start(hot?.data);
}
