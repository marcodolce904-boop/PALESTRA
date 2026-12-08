'use strict';

/* ---------- Stato salvato sul telefono ---------- */

const KEY = 'palestra-v1';
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');

let DATA = null;          // contenuto di data/schede.json
let S = load();           // dati dell'utente (solo localStorage)
let schedeAggiornate = false;
let KEYS = [];            // chiavi degli esercizi della schermata aperta

function norm(s) {
  s = s && typeof s === 'object' ? s : {};
  return {
    levelScelto: obj(s.levelScelto),
    corrente: obj(s.corrente),
    test: obj(s.test),
    storico: Array.isArray(s.storico) ? s.storico : [],
    ultimoAggiornato: typeof s.ultimoAggiornato === 'string' ? s.ultimoAggiornato : ''
  };
}
function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

function load() {
  try { return norm(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return norm({}); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Non riesco a salvare sul telefono'); }
}

/* ---------- Utilità ---------- */

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// I testi delle schede vengono dal repository: possono contenere <b>.
const rich = v => String(v == null ? '' : v);

function today() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function parseDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
function fmtDate(iso, long) {
  const opts = long
    ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
    : { weekday: 'short', day: 'numeric', month: 'short' };
  try { return parseDate(iso).toLocaleDateString('it-IT', opts); } catch (e) { return iso; }
}
function fmtShort(iso) {
  try { return parseDate(iso).toLocaleDateString('it-IT'); } catch (e) { return iso; }
}

const exKey = (s, l, e) => s.id + '|' + l.name + '|' + e.name;
const findScheda = id => DATA.schede.find(s => s.id === id);

function currentLevel(s) {
  const name = S.levelScelto[s.id];
  return s.levels.find(l => l.name === name) || s.levels[0];
}
function cur(key) {
  if (!S.corrente[key]) S.corrente[key] = { serie: [], kg: '', note: '' };
  const c = S.corrente[key];
  if (!Array.isArray(c.serie)) c.serie = [];
  if (typeof c.kg !== 'string') c.kg = c.kg == null ? '' : String(c.kg);
  if (typeof c.note !== 'string') c.note = '';
  return c;
}
function lastWorkout(schedaId) {
  let best = '';
  for (const x of S.storico) if (x.scheda === schedaId && x.data > best) best = x.data;
  return best;
}
function lastKg(key) {
  const list = S.storico.slice().sort((a, b) => (b.data + b.id).localeCompare(a.data + a.id));
  for (const x of list) {
    const e = (x.esercizi || []).find(e => e.chiave === key);
    if (e && String(e.kg || '').trim()) return { kg: e.kg, data: x.data };
  }
  return null;
}
function titleOf(schedaId, fallback) {
  const s = DATA && findScheda(schedaId);
  return s ? s.title : (fallback || schedaId);
}

/* ---------- Caricamento delle schede ---------- */

async function loadData() {
  const r = await fetch('data/schede.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const d = await r.json();
  if (!d || !Array.isArray(d.schede)) throw new Error('formato');
  d.schede.forEach(s => { if (!Array.isArray(s.levels) || !s.levels.length) s.levels = [{ name: 'Scheda', exercises: [] }]; });
  return d;
}

async function start() {
  try {
    DATA = await loadData();
  } catch (e) {
    app.innerHTML = '<h1>Palestra</h1><p>Non riesco a caricare le schede. ' +
      'Apri l’app almeno una volta con la connessione, poi funziona anche offline.</p>' +
      '<p><button class="btn" type="button" onclick="location.reload()">Riprova</button></p>';
    return;
  }
  const agg = String(DATA.aggiornato || '');
  if (agg) {
    if (S.ultimoAggiornato && agg > S.ultimoAggiornato) schedeAggiornate = true;
    if (agg !== S.ultimoAggiornato) { S.ultimoAggiornato = agg; save(); }
  }
  if (schedeAggiornate) showBanner('Schede aggiornate al ' + fmtShort(agg), 'OK', hideBanner);
  render(true);
}

/* ---------- Routing ---------- */

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, ...rest] = h.split('/');
  return { name: name || 'home', arg: decodeURIComponent(rest.join('/')) };
}
window.addEventListener('hashchange', () => render(true));

function render(top) {
  if (!DATA) return;
  const r = route();
  let html;
  if (r.name === 'scheda' && findScheda(r.arg)) html = viewScheda(findScheda(r.arg));
  else if (r.name === 'storico') html = viewStorico();
  else if (r.name === 'riepilogo') html = viewRiepilogo();
  else if (r.name === 'backup') html = viewBackup();
  else html = viewHome();
  app.innerHTML = html;
  if (top) window.scrollTo(0, 0);
}

/* ---------- Home ---------- */

function viewHome() {
  const cards = DATA.schede.map(s => {
    const last = lastWorkout(s.id);
    return `<a class="card" href="#/scheda/${encodeURIComponent(s.id)}">
      <span class="day">${esc(s.day)}</span>
      <h2>${esc(s.title)}</h2>
      <p>${rich(s.subtitle)}</p>
      <span class="last">${last ? 'Ultimo allenamento: ' + esc(fmtDate(last)) : '<span class="muted">Mai fatta finora</span>'}</span>
    </a>`;
  }).join('');
  return `<h1>Palestra</h1>
    <div class="cards">${cards}</div>
    <div class="menu">
      <a class="btn ghost block" href="#/storico">Storico</a>
      <a class="btn ghost block" href="#/riepilogo">Riepilogo per Claude</a>
      <a class="btn ghost block" href="#/backup">Backup</a>
    </div>
    <div class="foot">
      ${DATA.nota ? `<p>${rich(DATA.nota)}</p>` : ''}
      ${DATA.aggiornato ? `<p>Schede aggiornate al ${esc(fmtShort(DATA.aggiornato))}.</p>` : ''}
    </div>`;
}

/* ---------- Scheda ---------- */

function viewScheda(s) {
  const l = currentLevel(s);
  KEYS = l.exercises.map(e => exKey(s, l, e));

  const boxes = (s.boxes || []).map(b => `<section class="box">
      <h3>${esc(b.title)}</h3>
      <ul>${(b.items || []).map(i => `<li>${rich(i)}</li>`).join('')}</ul>
    </section>`).join('');

  const tabs = s.levels.length > 1
    ? `<div class="tabs" role="tablist">${s.levels.map(x =>
        `<button type="button" class="tab" role="tab" aria-selected="${x === l}" data-act="level" data-level="${esc(x.name)}">${esc(x.name)}</button>`
      ).join('')}</div>` : '';

  const tests = Array.isArray(l.test) && l.test.length
    ? `<section class="box">
        <h3>Test per passare al livello successivo</h3>
        ${l.test.map((t, i) => {
          const k = s.id + '|' + l.name + '|' + i;
          return `<label class="check"><input type="checkbox" data-act="test" data-key="${esc(k)}" ${S.test[k] ? 'checked' : ''}><span>${rich(t)}</span></label>`;
        }).join('')}
      </section>` : '';

  return `<a class="back" href="#/">‹ Schede</a>
    <h1>${esc(s.title)}</h1>
    <p class="sub">${esc(s.day)} · ${rich(s.subtitle)}</p>
    ${boxes}
    ${s.warmup ? `<p class="warmup">${rich(s.warmup)}</p>` : ''}
    ${tabs}
    ${l.sub ? `<p class="sub">${rich(l.sub)}</p>` : ''}
    ${tests}
    ${summaryTable(l)}
    ${l.exercises.map((e, i) => exCard(e, i)).join('')}
    <div class="actions">
      <button type="button" class="btn big block" data-act="finish">Allenamento finito</button>
      <button type="button" class="btn ghost block" data-act="reset">Azzera spunte e note</button>
    </div>`;
}

function summaryTable(l) {
  let lastGroup = null;
  const rows = l.exercises.map((e, i) => {
    let g = '';
    if (e.group && e.group !== lastGroup) {
      g = `<tr class="grp"><th colspan="4">${esc(e.group)}</th></tr>`;
      lastGroup = e.group;
    }
    return g + `<tr>
      <td><a href="#" data-act="goto" data-i="${i}">${i + 1}. ${esc(e.name)}</a></td>
      <td class="n">${esc(e.sets)}${e.sets13 ? ` <span class="muted">(${esc(e.sets13)})</span>` : ''}</td>
      <td>${esc(e.reps)}</td>
      <td class="n">${esc(e.rest)}</td>
    </tr>`;
  }).join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th>Esercizio</th><th>Serie</th><th>Rip.</th><th>Riposo</th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function photo(src, alt) {
  return src ? `<img class="photo" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async" onerror="this.remove()">` : '';
}

function exCard(e, i) {
  const key = KEYS[i];
  const c = S.corrente[key] || { serie: [], kg: '', note: '' };
  const n = Number(e.sets) || 0;
  const done = n > 0 && Array.from({ length: n }, (_, j) => !!c.serie[j]).every(Boolean);
  const last = e.weight ? lastKg(key) : null;
  const alts = Array.isArray(e.alts) ? e.alts : [];

  return `<article class="ex${done ? ' done' : ''}" id="ex-${i}">
    <div class="ex-head">
      <span class="num">${i + 1}</span>
      <div>${e.group ? `<div class="group">${esc(e.group)}</div>` : ''}<h2>${esc(e.name)}</h2></div>
    </div>
    <div class="badges">
      <span class="badge">${esc(e.sets)} × ${esc(e.reps)}</span>
      ${e.sets13 ? `<span class="badge">Sett. 1-3: ${esc(e.sets13)} serie</span>` : ''}
      ${e.rest ? `<button type="button" class="badge rest" data-act="timer" data-i="${i}" aria-label="Avvia recupero ${esc(e.rest)}">⏱ ${esc(e.rest)}</button>` : ''}
    </div>
    ${photo(e.img, e.name)}
    ${Array.isArray(e.how) && e.how.length ? `<ul class="how">${e.how.map(h => `<li>${rich(h)}</li>`).join('')}</ul>` : ''}
    ${e.warn ? `<p class="warn">⚠ ${rich(e.warn)}</p>` : ''}
    ${alts.length ? `<details class="alts"><summary>Alternative (${alts.length})</summary>
      ${alts.map(a => `<div class="alt"><p>${rich(a.text)}</p>${photo(a.img, a.text)}</div>`).join('')}
    </details>` : ''}
    <div class="sets" role="group" aria-label="Serie">
      ${Array.from({ length: n }, (_, j) =>
        `<button type="button" class="set" data-act="set" data-i="${i}" data-j="${j}" aria-pressed="${!!c.serie[j]}" aria-label="Serie ${j + 1}">${j + 1}</button>`
      ).join('')}
    </div>
    ${e.weight ? `<label class="field"><span>Carico kg</span>
        <input type="text" inputmode="decimal" autocomplete="off" data-field="kg" data-i="${i}" value="${esc(c.kg)}" placeholder="0"></label>
      <p class="lastkg">${last ? `La volta scorsa: <b>${esc(last.kg)} kg</b> (${esc(fmtDate(last.data))})` : 'La volta scorsa: nessun dato'}</p>` : ''}
    <label class="field"><span>Note</span>
      <textarea rows="2" data-field="note" data-i="${i}" placeholder="Come è andata, sensazioni, macchina usata…">${esc(c.note)}</textarea></label>
  </article>`;
}

function schedaCtx() {
  const r = route();
  const s = r.name === 'scheda' && findScheda(r.arg);
  return s ? { s, l: currentLevel(s) } : null;
}

function finish() {
  const ctx = schedaCtx();
  if (!ctx) return;
  const { s, l } = ctx;
  const esercizi = [];
  l.exercises.forEach(e => {
    const c = S.corrente[exKey(s, l, e)];
    if (!c) return;
    const fatte = (c.serie || []).slice(0, Number(e.sets) || 0).filter(Boolean).length;
    const note = (c.note || '').trim();
    if (!fatte && !note) return;
    esercizi.push({
      nome: e.name,
      chiave: exKey(s, l, e),
      serie: fatte,
      di: Number(e.sets) || 0,
      kg: e.weight ? String(c.kg || '').trim() : '',
      note
    });
  });
  if (!esercizi.length) { toast('Segna almeno una serie prima di finire'); return; }
  S.storico.unshift({ id: Date.now(), data: today(), scheda: s.id, titolo: s.title, livello: l.name, esercizi });
  l.exercises.forEach(e => {
    const c = S.corrente[exKey(s, l, e)];
    if (c) { c.serie = []; c.note = ''; }
  });
  save();
  stopTimer();
  render(true);
  toast('Allenamento salvato nello storico');
}

function resetScheda() {
  const ctx = schedaCtx();
  if (!ctx) return;
  const { s, l } = ctx;
  confirmBox('Vuoi togliere tutte le spunte e le note di questa scheda? I carichi restano.', 'Azzera').then(ok => {
    if (!ok) return;
    l.exercises.forEach(e => {
      const c = S.corrente[exKey(s, l, e)];
      if (c) { c.serie = []; c.note = ''; }
    });
    save();
    render(false);
    toast('Scheda azzerata');
  });
}

/* ---------- Storico ---------- */

function viewStorico() {
  const list = S.storico.slice().sort((a, b) => (b.data + b.id).localeCompare(a.data + a.id));
  const items = list.map(x => `<section class="sess">
      <div class="sess-head">
        <div>
          <h2>${esc(fmtDate(x.data, true))}</h2>
          <p class="muted">${esc(titleOf(x.scheda, x.titolo))}${x.livello && x.livello !== 'Scheda' ? ' · ' + esc(x.livello) : ''}</p>
        </div>
        <button type="button" class="btn link" data-act="del" data-id="${esc(x.id)}">Cancella</button>
      </div>
      <ul>${(x.esercizi || []).map(e => `<li><b>${esc(e.nome)}</b>: ${esc(e.serie)}/${esc(e.di)} serie${e.kg ? ', ' + esc(e.kg) + ' kg' : ''}${e.note ? `<br><span class="muted">${esc(e.note)}</span>` : ''}</li>`).join('')}</ul>
    </section>`).join('');
  return `<a class="back" href="#/">‹ Schede</a>
    <h1>Storico</h1>
    ${items || '<p class="empty">Ancora nessun allenamento salvato. Alla fine di una seduta premi “Allenamento finito”.</p>'}`;
}

function deleteSession(id) {
  const x = S.storico.find(x => String(x.id) === String(id));
  if (!x) return;
  confirmBox(`Cancellare l’allenamento di ${fmtDate(x.data, true)} (${titleOf(x.scheda, x.titolo)})?`, 'Cancella').then(ok => {
    if (!ok) return;
    S.storico = S.storico.filter(y => y !== x);
    save();
    render(false);
    toast('Allenamento cancellato');
  });
}

/* ---------- Riepilogo per Claude ---------- */

function buildReport() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 28);
  const fromIso = from.getFullYear() + '-' + String(from.getMonth() + 1).padStart(2, '0') + '-' + String(from.getDate()).padStart(2, '0');
  const list = S.storico.filter(x => x.data >= fromIso)
    .sort((a, b) => (a.data + a.id).localeCompare(b.data + b.id));

  const out = [];
  out.push(`RIEPILOGO ALLENAMENTI dal ${fmtShort(fromIso)} al ${fmtShort(today())}`);
  if (DATA.aggiornato) out.push(`Versione delle schede: ${DATA.aggiornato}`);
  out.push(`Sessioni: ${list.length}`);
  out.push('');

  if (!list.length) out.push('Nessun allenamento nelle ultime 4 settimane.');
  for (const x of list) {
    const liv = x.livello && x.livello !== 'Scheda' ? ` (${x.livello})` : '';
    out.push(`== ${fmtDate(x.data, true)} · ${titleOf(x.scheda, x.titolo)}${liv} ==`);
    for (const e of x.esercizi || []) {
      let line = `- ${e.nome}: ${e.serie}/${e.di} serie`;
      if (e.kg) line += `, ${e.kg} kg`;
      if (e.note) line += `. Note: ${e.note}`;
      out.push(line);
    }
    out.push('');
  }

  const tests = [];
  for (const s of DATA.schede) for (const l of s.levels) (l.test || []).forEach((t, i) => {
    if (S.test[s.id + '|' + l.name + '|' + i]) tests.push(`- ${s.title}, ${l.name}: ${String(t).replace(/<[^>]+>/g, '')}`);
  });
  out.push('TEST DEI LIVELLI SUPERATI');
  out.push(...(tests.length ? tests : ['Nessuno per ora.']));

  const levels = DATA.schede.filter(s => s.levels.length > 1).map(s => `- ${s.title}: ${currentLevel(s).name}`);
  if (levels.length) { out.push(''); out.push('LIVELLO IN USO'); out.push(...levels); }
  return out.join('\n');
}

function viewRiepilogo() {
  return `<a class="back" href="#/">‹ Schede</a>
    <h1>Riepilogo per Claude</h1>
    <p class="muted">Le ultime 4 settimane. Copialo e incollalo nella chat con Claude: vedrà carichi e progressi e potrà proporre modifiche alle schede.</p>
    <div class="actions"><button type="button" class="btn big block" data-act="copy">Copia</button></div>
    <textarea class="report" id="report" readonly>${esc(buildReport())}</textarea>`;
}

async function copyReport() {
  const ta = $('#report');
  const text = ta.value;
  try {
    await navigator.clipboard.writeText(text);
    toast('Copiato: ora incollalo nella chat');
  } catch (e) {
    ta.focus();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) {}
    toast(ok ? 'Copiato: ora incollalo nella chat' : 'Testo selezionato: tieni premuto e scegli Copia');
  }
}

/* ---------- Backup ---------- */

function viewBackup() {
  return `<a class="back" href="#/">‹ Schede</a>
    <h1>Backup</h1>
    <p>I tuoi allenamenti sono salvati solo su questo telefono. Ogni tanto esporta un backup e tienilo al sicuro (per esempio in File o iCloud Drive).</p>
    <p class="muted">Sul telefono adesso: ${S.storico.length} allenamenti nello storico.</p>
    <div class="actions">
      <button type="button" class="btn big block" data-act="export">Esporta</button>
      <label class="btn ghost block file-btn">Importa un backup
        <input type="file" accept=".json,application/json" data-act="import"></label>
    </div>`;
}

function exportBackup() {
  const payload = Object.assign({ app: 'palestra', esportato: new Date().toISOString() }, S);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `palestra-backup-${today()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('Backup esportato');
}

function importBackup(input) {
  const f = input.files && input.files[0];
  input.value = '';
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    let d;
    try { d = JSON.parse(reader.result); } catch (e) { toast('Il file non è un backup valido'); return; }
    if (!d || typeof d !== 'object' || (!Array.isArray(d.storico) && !d.corrente)) { toast('Il file non è un backup di Palestra'); return; }
    const n = Array.isArray(d.storico) ? d.storico.length : 0;
    const when = d.esportato ? ' del ' + fmtShort(String(d.esportato).slice(0, 10)) : '';
    confirmBox(`Ripristinare il backup${when} (${n} allenamenti)? I dati attuali su questo telefono verranno sostituiti.`, 'Ripristina').then(ok => {
      if (!ok) return;
      const keep = S.ultimoAggiornato;
      S = norm(d);
      S.ultimoAggiornato = keep;
      save();
      render(false);
      toast('Backup ripristinato');
    });
  };
  reader.onerror = () => toast('Non riesco a leggere il file');
  reader.readAsText(f);
}

/* ---------- Timer di recupero ---------- */

const T = { end: 0, total: 0, id: 0, hideId: 0 };
let audioCtx = null;

function parseRest(str) {
  const m = String(str || '').match(/(\d+(?:[.,]\d+)?)\s*(?:-\s*\d+(?:[.,]\d+)?\s*)?(min|m|sec|s)/i);
  if (!m) return 90;
  const v = parseFloat(m[1].replace(',', '.'));
  return Math.round(/^m/i.test(m[2]) ? v * 60 : v);
}

function startTimer(sec, label) {
  unlockAudio();
  T.total = sec;
  T.end = Date.now() + sec * 1000;
  clearTimeout(T.hideId);
  $('#timer').classList.remove('done');
  $('#timer-label').textContent = 'Recupero · ' + label;
  $('#timer').hidden = false;
  clearInterval(T.id);
  T.id = setInterval(tick, 250);
  tick();
}
function addTimer(sec) {
  if ($('#timer').classList.contains('done')) { startTimer(sec, 'extra'); return; }
  T.end += sec * 1000;
  T.total += sec;
  tick();
}
function stopTimer() {
  clearInterval(T.id);
  clearTimeout(T.hideId);
  $('#timer').hidden = true;
  $('#timer').classList.remove('done');
}
function tick() {
  const left = Math.max(0, Math.ceil((T.end - Date.now()) / 1000));
  $('#timer-time').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  $('#timer-fill').style.width = (T.total ? (1 - left / T.total) * 100 : 100) + '%';
  if (left <= 0) {
    clearInterval(T.id);
    $('#timer').classList.add('done');
    $('#timer-label').textContent = 'Recupero finito: si riparte!';
    try { if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {}
    beep();
    T.hideId = setTimeout(stopTimer, 15000);
  }
}
function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) {}
}
function beep() {
  if (!audioCtx) return;
  try {
    [0, 0.35, 0.7].forEach(t => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.3, audioCtx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.25);
      o.connect(g).connect(audioCtx.destination);
      o.start(audioCtx.currentTime + t);
      o.stop(audioCtx.currentTime + t + 0.3);
    });
  } catch (e) {}
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !$('#timer').hidden && !$('#timer').classList.contains('done')) tick();
});

/* ---------- Conferma, toast, banner ---------- */

function confirmBox(msg, okLabel) {
  return new Promise(resolve => {
    const m = $('#modal');
    $('#modal-msg').textContent = msg;
    $('#modal-ok').textContent = okLabel || 'Conferma';
    m.hidden = false;
    $('#modal-no').focus();
    const done = v => {
      m.hidden = true;
      m.onclick = null;
      document.removeEventListener('keydown', onKey);
      resolve(v);
    };
    const onKey = e => { if (e.key === 'Escape') done(false); };
    document.addEventListener('keydown', onKey);
    m.onclick = e => {
      if (e.target.id === 'modal-ok') done(true);
      else if (e.target.id === 'modal-no' || e.target === m) done(false);
    };
  });
}

let toastId = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastId);
  toastId = setTimeout(() => { t.hidden = true; }, 2600);
}

function showBanner(text, btnLabel, onBtn) {
  const b = $('#banner');
  b.innerHTML = `<span>${esc(text)}</span><button type="button" class="btn small">${esc(btnLabel)}</button>`;
  b.querySelector('button').onclick = onBtn;
  b.hidden = false;
}
function hideBanner() { $('#banner').hidden = true; }

/* ---------- Eventi ---------- */

app.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT') return;
  const act = el.dataset.act;
  if (act === 'set') {
    const i = +el.dataset.i, j = +el.dataset.j;
    const c = cur(KEYS[i]);
    c.serie[j] = !c.serie[j];
    for (let k = 0; k < c.serie.length; k++) c.serie[k] = !!c.serie[k];
    save();
    el.setAttribute('aria-pressed', String(c.serie[j]));
    const card = el.closest('.ex');
    const all = [...card.querySelectorAll('.set')].every(b => b.getAttribute('aria-pressed') === 'true');
    card.classList.toggle('done', all);
  } else if (act === 'timer') {
    const ctx = schedaCtx();
    const ex = ctx && ctx.l.exercises[+el.dataset.i];
    if (ex) startTimer(parseRest(ex.rest), ex.name);
  } else if (act === 'level') {
    const ctx = schedaCtx();
    if (!ctx) return;
    S.levelScelto[ctx.s.id] = el.dataset.level;
    save();
    render(false);
  } else if (act === 'goto') {
    e.preventDefault();
    const card = document.getElementById('ex-' + el.dataset.i);
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (act === 'finish') finish();
  else if (act === 'reset') resetScheda();
  else if (act === 'del') deleteSession(el.dataset.id);
  else if (act === 'copy') copyReport();
  else if (act === 'export') exportBackup();
});

app.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.field && el.dataset.i != null) {
    cur(KEYS[+el.dataset.i])[el.dataset.field] = el.value;
    save();
  }
});

app.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.act === 'test') {
    if (el.checked) S.test[el.dataset.key] = true; else delete S.test[el.dataset.key];
    save();
  } else if (el.dataset.act === 'import') importBackup(el);
});

$('#timer').addEventListener('click', e => {
  const act = e.target.dataset && e.target.dataset.act;
  if (act === 'timer-add') addTimer(30);
  else if (act === 'timer-stop') stopTimer();
});

/* ---------- Service worker ---------- */

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) showBanner('Nuova versione dell’app pronta', 'Aggiorna', () => location.reload());
  });
}

start();
