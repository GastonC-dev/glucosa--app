// =====================================================================
// GUÍA RÁPIDA PARA LEER ESTE ARCHIVO
// Es JavaScript "puro": no usa bibliotecas ni frameworks. El navegador lo
// ejecuta tal cual, de arriba hacia abajo, cuando se abre index.html.
//
// Conceptos que vas a ver mucho:
//  - const / let: crean variables. const = no se reasigna; let = sí.
//  - (a, b) => a + b  es una "función flecha": una forma corta de escribir
//      function (a, b) { return a + b; }
//  - condicion ? valorSiSi : valorSiNo  es un "if" en una sola línea.
//  - `Hola ${nombre}`  (con comillas invertidas) es un texto con valores
//      metidos adentro. Lo usamos para armar HTML desde JavaScript.
//  - async / await: algunas operaciones tardan (leer la base, comprimir una
//      foto). "await" espera a que terminen sin congelar la pantalla. Solo se
//      puede usar await dentro de una función marcada como async.
//  - Promise: un "te lo doy cuando esté". await espera una Promise.
//  - x?.y  lee y solo si x existe.   a ?? b  usa b si a es null/undefined.
//
// Orden del archivo:
//  1. Base de datos (guardar y leer registros)
//  2. Ajustes y utilidades (funciones chiquitas que se usan en todos lados)
//  3. Cálculos (suba de una comida, promedios)
//  4. Dibujar en pantalla (tarjetas, gráficos, cada pestaña)
//  5. Formulario (abrir, completar, guardar)
//  6. Eventos (qué pasa cuando tocás cada botón)
//  7. Exportar / importar
// =====================================================================
'use strict';
/* Glucosa: diario personal de comidas, glucosa e insulina. Todo se guarda en IndexedDB del celular. */

// Constantes generales. MIN = un minuto en milisegundos (JavaScript mide el
// tiempo en milisegundos desde 1970; a ese número le decimos "ts").
const VERSION = '0.1.0';
const DB_NAME = 'glucosa';
const STORE = 'entries';
const MIN = 60 * 1000;

// =====================================================================
// 1. BASE DE DATOS
// Usamos IndexedDB, una base de datos que trae el navegador. Vive en el
// celular. Tiene un "almacén" (STORE) llamado 'entries' donde cada registro
// es un objeto como:
//   { id: 'abc123', kind: 'meal', ts: 1765382400000, desc: 'Fideos',
//     gBefore: 120, gNow: 190, g1h: 230, g2h: null, tags: ['Estrés'], photo: <imagen> }
// kind puede ser 'meal' (comida), 'insulin' (insulina) o 'reading' (medición).
// Hay un índice por 'ts' para buscar rápido por fecha.
// =====================================================================
// ---------- Base de datos ----------
let dbp;
// db(): abre la base (la primera vez la crea). Guarda la conexión en dbp
// para no abrirla de nuevo cada vez.
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const s = r.result.createObjectStore(STORE, { keyPath: 'id' });
      s.createIndex('ts', 'ts');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
// tx(): ejecuta una operación dentro de una "transacción" (un paquete de
// cambios que se aplica entero o no se aplica). mode = 'readonly' o 'readwrite'.
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
  });
}
// Las 4 operaciones que usa todo el resto del código:
//   put(registro)  -> guarda (crea, o reemplaza si ya existe ese id)
//   del(id)        -> borra
//   getOne(id)     -> lee un registro
//   range(desde, hasta) -> lee todos los registros entre dos horas (ts)
const put = (e) => tx('readwrite', (s) => s.put(e));
const del = (id) => tx('readwrite', (s) => s.delete(id));
const getOne = (id) => tx('readonly', (s) => s.get(id));
async function range(from, to) {
  const d = await db();
  return new Promise((res, rej) => {
    const out = [];
    const r = d.transaction(STORE).objectStore(STORE).index('ts').openCursor(IDBKeyRange.bound(from, to));
    r.onsuccess = () => { const c = r.result; if (c) { out.push(c.value); c.continue(); } else res(out); };
    r.onerror = () => rej(r.error);
  });
}
// all(): lee todos los registros (se usa para exportar).
const all = () => tx('readonly', (s) => s.getAll());

// =====================================================================
// 2. AJUSTES Y UTILIDADES
// Los ajustes (rango objetivo) se guardan aparte, en localStorage: un lugar
// simple del navegador para guardar textos chicos.
// =====================================================================
// ---------- Ajustes ----------
const settings = Object.assign({ low: 70, high: 180 }, JSON.parse(localStorage.getItem('glucosa.settings') || '{}'));
const saveSettings = () => localStorage.setItem('glucosa.settings', JSON.stringify(settings));

// Funciones auxiliares cortitas:
//   $('#id')     -> busca UN elemento del HTML (como en CSS: #id, .clase)
//   $$('.clase') -> busca TODOS los que coinciden, como lista
//   num(texto)   -> convierte lo que escribiste en número, o null si está vacío
//   uid()        -> inventa un id único para un registro nuevo
//   fmtTime/fmtDate -> formatean horas y fechas para mostrar
//   esc(texto)   -> "escapa" texto para meterlo en HTML sin romperlo
//   cls(valor)   -> 'lo' / 'ok' / 'hi' según el rango (para pintar de color)
//   toast(msg)   -> muestra el cartelito negro de abajo ("Guardado")
// ---------- Utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = (n) => String(n).padStart(2, '0');
const dayStart = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
const fmtTime = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDate = (ts) => new Date(ts).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
const toLocalInput = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const toDateInput = (ts) => toLocalInput(ts).slice(0, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function cls(v) { if (v == null) return ''; return v < settings.low ? 'lo' : v > settings.high ? 'hi' : 'ok'; }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }

// =====================================================================
// 3. CÁLCULOS
// mealPeak = el valor más alto después de comer (actual, 1 h o 2 h).
// mealRise = cuánto subió: pico menos la glucosa previa.
// glucosePoints = junta todas las mediciones con su hora, para graficar.
// stats = promedio, mínimo, máximo y % dentro del rango.
// =====================================================================
// Picos y subas de una comida
function mealPeak(m) { const v = [m.gNow, m.g1h, m.g2h].filter((x) => x != null); return v.length ? Math.max(...v) : null; }
function mealRise(m) { const p = mealPeak(m); return p != null && m.gBefore != null ? p - m.gBefore : null; }

// Puntos de glucosa con su hora (para gráficos y estadísticas)
function glucosePoints(entries) {
  const pts = [];
  for (const e of entries) {
    if (e.kind === 'reading' && e.value != null) pts.push({ ts: e.ts, v: e.value });
    if (e.kind === 'meal') {
      if (e.gBefore != null) pts.push({ ts: e.ts - 1, v: e.gBefore });
      if (e.gNow != null) pts.push({ ts: e.ts, v: e.gNow });
      if (e.g1h != null) pts.push({ ts: e.ts + 60 * MIN, v: e.g1h });
      if (e.g2h != null) pts.push({ ts: e.ts + 120 * MIN, v: e.g2h });
    }
  }
  return pts.sort((a, b) => a.ts - b.ts);
}
function stats(pts) {
  if (!pts.length) return null;
  const vs = pts.map((p) => p.v);
  const avg = vs.reduce((a, b) => a + b, 0) / vs.length;
  const inR = vs.filter((v) => v >= settings.low && v <= settings.high).length;
  return { n: vs.length, avg: Math.round(avg), min: Math.min(...vs), max: Math.max(...vs), tir: Math.round((inR / vs.length) * 100) };
}

// Fotos: antes de guardar una foto la achicamos (máx. 1280 px) para que no
// ocupe tanto. photoURL() crea una dirección temporal para mostrarla.
// ---------- Fotos ----------
async function compressImage(file, maxSide = 1280, quality = 0.8) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', quality));
}
const urls = new Map();
function photoURL(e) {
  if (!e.photo) return null;
  if (!urls.has(e.id)) urls.set(e.id, URL.createObjectURL(e.photo));
  return urls.get(e.id);
}
function dropURL(id) { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } }

// =====================================================================
// 4. DIBUJAR EN PANTALLA
// Estas funciones reciben datos y DEVUELVEN TEXTO HTML. Después ese texto se
// mete en la página con elemento.innerHTML = texto.
// itemHTML(registro) -> la tarjeta de un registro en la lista.
// =====================================================================
// ---------- Render de items ----------
function itemHTML(e) {
  const time = fmtTime(e.ts);
  if (e.kind === 'meal') {
    const p = photoURL(e);
    const rise = mealRise(e);
    const vals = [
      e.gBefore != null && `<span class="pill ${cls(e.gBefore)}">Previa ${e.gBefore}</span>`,
      e.gNow != null && `<span class="pill ${cls(e.gNow)}">Actual ${e.gNow}</span>`,
      e.g1h != null && `<span class="pill ${cls(e.g1h)}">1 h ${e.g1h}</span>`,
      e.g2h != null && `<span class="pill ${cls(e.g2h)}">2 h ${e.g2h}</span>`,
      e.carbs != null && `<span class="pill">${e.carbs} g HC</span>`,
      ...(e.tags || []).map((t) => `<span class="pill">${esc(t)}</span>`),
    ].filter(Boolean).join('');
    return `<div class="item" data-id="${e.id}">
      ${p ? `<img class="thumb" src="${p}" alt="" data-photo="${e.id}">` : '<div class="ico">🍽️</div>'}
      <div class="body"><div class="t">${esc(e.desc || e.mealType)}</div>
        <div class="m">${time} · ${esc(e.mealType)}${e.notes ? ' · ' + esc(e.notes) : ''}</div>
        <div class="vals">${vals}</div></div>
      ${rise != null ? `<div class="rise ${rise > 50 ? 'hi' : ''}" style="color:var(--${rise > 50 ? 'high' : 'ok'})">${rise > 0 ? '+' : ''}${rise}<small>suba</small></div>` : ''}
    </div>`;
  }
  if (e.kind === 'insulin') {
    return `<div class="item" data-id="${e.id}"><div class="ico">💉</div>
      <div class="body"><div class="t">Insulina ${e.insulinType === 'lenta' ? 'lenta' : 'rápida'} · ${e.units ?? '?'} U</div>
      <div class="m">${time}${e.notes ? ' · ' + esc(e.notes) : ''}</div></div></div>`;
  }
  return `<div class="item" data-id="${e.id}"><div class="ico">🩸</div>
    <div class="body"><div class="t"><span class="pill ${cls(e.value)}">${e.value} mg/dL</span></div>
    <div class="m">${time}${e.notes ? ' · ' + esc(e.notes) : ''}</div></div></div>`;
}

// summaryHTML(): los cuadritos de promedio, % en rango, mín–máx, etc.
function summaryHTML(entries) {
  const s = stats(glucosePoints(entries));
  const ins = entries.filter((e) => e.kind === 'insulin');
  const rap = ins.filter((e) => e.insulinType !== 'lenta').reduce((a, e) => a + (e.units || 0), 0);
  const len = ins.filter((e) => e.insulinType === 'lenta').reduce((a, e) => a + (e.units || 0), 0);
  const meals = entries.filter((e) => e.kind === 'meal').length;
  const box = (v, l) => `<div class="stat"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  return [
    box(s ? s.avg : '–', 'Promedio mg/dL'),
    box(s ? `${s.tir}%` : '–', `En rango ${settings.low}–${settings.high}`),
    box(s ? `${s.min}–${s.max}` : '–', 'Mín–máx'),
    box(meals, 'Comidas'),
    box(`${rap} / ${len}`, 'Insulina U (ráp/lenta)'),
  ].join('');
}

// Gráfico del día: se dibuja con SVG (un dibujo hecho de texto: líneas,
// círculos y rectángulos con coordenadas). x() convierte una hora en posición
// horizontal; y() convierte mg/dL en posición vertical.
// ---------- Gráfico del día (SVG) ----------
function dayChart(entries, start) {
  const pts = glucosePoints(entries).filter((p) => p.ts >= start && p.ts < start + 86400000);
  if (!pts.length) return '<div class="empty">Sin mediciones este día</div>';
  const W = 340, H = 170, L = 30, R = 8, T = 8, B = 22;
  const maxV = Math.max(250, ...pts.map((p) => p.v) ) + 10, minV = 40;
  const x = (ts) => L + ((ts - start) / 86400000) * (W - L - R);
  const y = (v) => T + (1 - (v - minV) / (maxV - minV)) * (H - T - B);
  let g = `<rect x="${L}" y="${y(settings.high)}" width="${W - L - R}" height="${y(settings.low) - y(settings.high)}" fill="var(--band)"/>`;
  for (const v of [settings.low, settings.high]) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--ok)" stroke-dasharray="3 3" stroke-width=".6"/><text x="${L - 3}" y="${y(v) + 3}" text-anchor="end">${v}</text>`;
  for (let h = 0; h <= 24; h += 6) g += `<text x="${x(start + h * 3600000)}" y="${H - 6}" text-anchor="middle">${pad(h)}h</text>`;
  for (const e of entries) {
    if (e.ts < start || e.ts >= start + 86400000) continue;
    if (e.kind === 'meal') g += `<line x1="${x(e.ts)}" x2="${x(e.ts)}" y1="${T}" y2="${H - B}" stroke="var(--brand)" stroke-width=".8" opacity=".5"/><text x="${x(e.ts)}" y="${T + 9}" text-anchor="middle" style="font-size:11px">🍽</text>`;
    if (e.kind === 'insulin') g += `<text x="${x(e.ts)}" y="${H - B - 3}" text-anchor="middle" style="font-size:10px">💉</text>`;
  }
  g += `<polyline fill="none" stroke="var(--ink)" stroke-width="1.4" points="${pts.map((p) => `${x(p.ts)},${y(p.v)}`).join(' ')}"/>`;
  for (const p of pts) g += `<circle cx="${x(p.ts)}" cy="${y(p.v)}" r="3" fill="var(--${p.v > settings.high ? 'high' : p.v < settings.low ? 'low' : 'ok'})"><title>${fmtTime(p.ts)} · ${p.v} mg/dL</title></circle>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Glucosa del día">${g}</svg>`;
}

// ---------- Gráfico de promedio diario ----------
function dailyChart(entries, days) {
  const today = dayStart(Date.now());
  const rows = [];
  for (let i = days - 1; i >= 0; i--) {
    const s = today - i * 86400000;
    const st = stats(glucosePoints(entries.filter((e) => e.ts >= s - 3 * 3600000 && e.ts < s + 86400000)).filter((p) => p.ts >= s && p.ts < s + 86400000));
    rows.push({ s, st });
  }
  if (!rows.some((r) => r.st)) return '<div class="empty">Todavía no hay datos en este período</div>';
  const W = 340, H = 170, L = 30, R = 8, T = 8, B = 22;
  const maxV = Math.max(250, ...rows.filter((r) => r.st).map((r) => r.st.max)) + 10, minV = 40;
  const bw = (W - L - R) / days;
  const x = (i) => L + i * bw + bw / 2;
  const y = (v) => T + (1 - (v - minV) / (maxV - minV)) * (H - T - B);
  let g = `<rect x="${L}" y="${y(settings.high)}" width="${W - L - R}" height="${y(settings.low) - y(settings.high)}" fill="var(--band)"/>`;
  for (const v of [settings.low, settings.high]) g += `<text x="${L - 3}" y="${y(v) + 3}" text-anchor="end">${v}</text>`;
  const step = Math.ceil(days / 7);
  rows.forEach((r, i) => {
    if ((days - 1 - i) % step === 0) { const d = new Date(r.s); g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${d.getDate()}/${d.getMonth() + 1}</text>`; }
    if (!r.st) return;
    g += `<line x1="${x(i)}" x2="${x(i)}" y1="${y(r.st.min)}" y2="${y(r.st.max)}" stroke="var(--muted)" stroke-width="1"/>`;
    g += `<circle cx="${x(i)}" cy="${y(r.st.avg)}" r="${Math.min(4, bw / 2.5)}" fill="var(--${r.st.avg > settings.high ? 'high' : r.st.avg < settings.low ? 'low' : 'ok'})"><title>${fmtDate(r.s)}: promedio ${r.st.avg}, mín ${r.st.min}, máx ${r.st.max}</title></circle>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Promedio diario con mínimo y máximo">${g}</svg><p class="hint" style="margin:4px 6px">Punto = promedio del día · línea = mínimo a máximo</p>`;
}

// Cada pestaña tiene su función render...(): lee de la base y dibuja.
// Son async porque esperan (await) a la base de datos.
// ---------- Vistas ----------
async function renderInicio() {
  const s = dayStart(Date.now());
  const es = await range(s, s + 86400000 - 1);
  $('#today-summary').innerHTML = summaryHTML(es);
  $('#today-chart').innerHTML = dayChart(es, s);
  $('#today-list').innerHTML = es.length ? es.slice().reverse().map(itemHTML).join('') : '<p class="hint">Todavía no cargaste nada hoy. Empezá con el botón Comida.</p>';
  renderPending();
}

async function renderPending() {
  const now = Date.now();
  const es = (await range(now - 6 * 3600000, now)).filter((e) => e.kind === 'meal');
  const cards = [];
  for (const m of es) {
    const need = [];
    if (m.g1h == null && now >= m.ts + 50 * MIN) need.push(['g1h', '1 h']);
    if (m.g2h == null && now >= m.ts + 110 * MIN) need.push(['g2h', '2 h']);
    const next = m.g1h == null && now < m.ts + 50 * MIN ? `Medí a las ${fmtTime(m.ts + 60 * MIN)} (1 h)` :
      m.g2h == null && now < m.ts + 110 * MIN ? `Medí a las ${fmtTime(m.ts + 120 * MIN)} (2 h)` : '';
    if (!need.length && !next) continue;
    cards.push(`<div class="pending-card" data-id="${m.id}"><b>${esc(m.desc || m.mealType)}</b> <span class="hint">(${fmtTime(m.ts)})</span>
      ${next ? `<div class="hint">⏰ ${next}</div>` : ''}
      ${need.map(([k, l]) => `<div class="row"><span>Glucosa a ${l}:</span><input type="number" inputmode="numeric" data-k="${k}" placeholder="mg/dL"><button class="primary" data-save="${k}">OK</button></div>`).join('')}
    </div>`);
  }
  $('#pending').innerHTML = cards.join('');
}

async function renderHistorial() {
  const inp = $('#hist-date');
  if (!inp.value) inp.value = toDateInput(Date.now());
  const [Y, M, D] = inp.value.split('-').map(Number);
  const s = new Date(Y, M - 1, D).getTime();
  const es = await range(s, s + 86400000 - 1);
  $('#hist-summary').innerHTML = summaryHTML(es);
  $('#hist-chart').innerHTML = dayChart(es, s);
  $('#hist-list').innerHTML = es.length ? es.map(itemHTML).join('') : '<p class="hint">Sin registros este día.</p>';
}

async function renderAnalisis() {
  const days = +$('#an-period').value;
  const from = dayStart(Date.now()) - (days - 1) * 86400000;
  const es = await range(from - 3 * 3600000, Date.now() + 86400000);
  const inPeriod = es.filter((e) => e.ts >= from);
  $('#an-stats').innerHTML = summaryHTML(inPeriod);
  $('#an-daily').innerHTML = dailyChart(es, days);
  const meals = inPeriod.filter((e) => e.kind === 'meal' && mealRise(e) != null);
  const rankRow = (m) => {
    const r = mealRise(m);
    return itemHTML(m).replace('<div class="m">', `<div class="m">${fmtDate(m.ts)} · `);
  };
  const sorted = meals.slice().sort((a, b) => mealRise(b) - mealRise(a));
  const none = '<p class="hint">Necesito comidas con glucosa previa y al menos una medición posterior (actual, 1 h o 2 h).</p>';
  $('#an-ranking').innerHTML = sorted.length ? sorted.slice(0, 10).map(rankRow).join('') : none;
  $('#an-best').innerHTML = sorted.length >= 4 ? sorted.slice(-5).reverse().map(rankRow).join('') : '<p class="hint">Aparece cuando haya al menos 4 comidas completas.</p>';
  // Factores
  const tags = [...new Set(meals.flatMap((m) => m.tags || []))];
  const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  const rows = tags.map((t) => {
    const w = meals.filter((m) => (m.tags || []).includes(t)).map(mealRise);
    const wo = meals.filter((m) => !(m.tags || []).includes(t)).map(mealRise);
    return { t, a: avg(w), n: w.length, b: avg(wo), m: wo.length };
  }).sort((x, y) => (y.a - (y.b ?? 0)) - (x.a - (x.b ?? 0)));
  $('#an-factors').innerHTML = rows.length ? rows.map((r) => `<div class="item"><div class="body"><div class="t">${esc(r.t)}</div>
      <div class="m">Con: ${r.a} mg/dL (${r.n} comidas) · Sin: ${r.b ?? '–'} mg/dL (${r.m} comidas)${r.n < 3 ? ' · pocos datos todavía' : ''}</div></div></div>`).join('')
    : '<p class="hint">Marcá factores al cargar comidas para ver comparaciones.</p>';
}

// show(): cambia de pestaña. refresh(): vuelve a dibujar la pestaña actual
// (se llama después de guardar o borrar algo).
const renders = { inicio: renderInicio, historial: renderHistorial, analisis: renderAnalisis, ajustes: renderAjustes };
let current = 'inicio';
function show(view) {
  current = view;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
  $$('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $('#title').textContent = { inicio: 'Glucosa', historial: 'Historial', analisis: 'Análisis', ajustes: 'Ajustes' }[view];
  renders[view]();
}
const refresh = () => renders[current]();

function renderAjustes() {
  $('#set-low').value = settings.low; $('#set-high').value = settings.high;
  $('#version').textContent = 'Versión ' + VERSION;
}

// =====================================================================
// 5. FORMULARIO (el mismo sirve para comida, insulina y medición)
// openForm(kind, id): si viene id, carga ese registro para editarlo; si no,
// lo deja vacío para uno nuevo. Muestra solo la parte que corresponde a kind.
// =====================================================================
// ---------- Formulario ----------
const form = $('#entry-form');
let pendingPhoto; // undefined = sin cambio, null = quitar, Blob = nueva
function setPhotoPreview(src) {
  $('#photo-preview').hidden = !src; $('#photo-remove').hidden = !src;
  if (src) $('#photo-preview').src = src;
}
async function openForm(kind, id) {
  form.reset(); pendingPhoto = undefined; setPhotoPreview(null);
  const e = id ? await getOne(id) : null;
  kind = e ? e.kind : kind;
  form.kind.value = kind; form.id.value = e ? e.id : '';
  for (const k of ['meal', 'insulin', 'reading']) $('.f-' + k, form).hidden = k !== kind;
  $('#form-title').textContent = (e ? 'Editar ' : 'Nueva ') + ({ meal: 'comida', insulin: 'insulina', reading: 'medición' }[kind]);
  $('#delete-btn').hidden = !e;
  form.ts.hidden = true;
  if (e) {
    for (const k of ['desc', 'mealType', 'gBefore', 'gNow', 'g1h', 'g2h', 'carbs', 'insulinType', 'units', 'value', 'notes']) if (form[k] && e[k] != null) form[k].value = e[k];
    $$('input[name=tag]', form).forEach((c) => (c.checked = (e.tags || []).includes(c.value)));
    form.late.checked = true; form.ts.hidden = false; form.ts.value = toLocalInput(e.ts);
    setPhotoPreview(photoURL(e));
  } else if (kind === 'meal') {
    // Proponer como "previa" la última medición de las últimas 3 horas
    const recent = glucosePoints(await range(Date.now() - 3 * 3600000, Date.now())).pop();
    if (recent) form.gBefore.value = recent.v;
    const h = new Date().getHours();
    form.mealType.value = h < 11 ? 'Desayuno' : h < 15 ? 'Almuerzo' : h < 19 ? 'Merienda' : 'Cena';
  }
  $('#form-dialog').showModal();
}
// Al tildar "Cargar con otra fecha/hora" aparece el selector de fecha.
form.late.addEventListener('change', () => {
  form.ts.hidden = !form.late.checked;
  if (form.late.checked && !form.ts.value) form.ts.value = toLocalInput(Date.now());
});
// Cuando elegís o sacás una foto: la comprimimos y mostramos la vista previa.
form.photo.addEventListener('change', async () => {
  const f = form.photo.files[0]; if (!f) return;
  try { pendingPhoto = await compressImage(f); } catch { pendingPhoto = f; }
  setPhotoPreview(URL.createObjectURL(pendingPhoto));
});
$('#photo-remove').addEventListener('click', () => { pendingPhoto = null; form.photo.value = ''; setPhotoPreview(null); });
$('#cancel-btn').addEventListener('click', () => $('#form-dialog').close());
$('#delete-btn').addEventListener('click', async () => {
  if (!confirm('¿Borrar este registro?')) return;
  dropURL(form.id.value); await del(form.id.value);
  $('#form-dialog').close(); toast('Registro borrado'); refresh();
});
// GUARDAR: esto corre cuando tocás "Guardar".
// Paso a paso:
//  1. ev.preventDefault() evita que el navegador recargue la página.
//  2. Si estamos editando, leemos el registro viejo (old) de la base.
//  3. Elegimos la hora: la que cargaste a mano, o la del registro viejo, o ahora.
//  4. Armamos el objeto e con los datos comunes (id, tipo, hora, notas).
//  5. Según el tipo, le agregamos los campos propios y validamos.
//  6. put(e) lo guarda en la base. Cerramos el formulario y redibujamos.
form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const kind = form.kind.value;
  const old = form.id.value ? await getOne(form.id.value) : null;
  const ts = form.late.checked && form.ts.value ? new Date(form.ts.value).getTime() : old ? old.ts : Date.now();
  const e = { id: old ? old.id : uid(), kind, ts, notes: form.notes.value.trim(), created: old ? old.created : Date.now(), updated: Date.now() };
  if (kind === 'meal') {
    Object.assign(e, {
      desc: form.desc.value.trim(), mealType: form.mealType.value,
      gBefore: num(form.gBefore.value), gNow: num(form.gNow.value), g1h: num(form.g1h.value), g2h: num(form.g2h.value),
      carbs: num(form.carbs.value), tags: $$('input[name=tag]:checked', form).map((c) => c.value),
      photo: pendingPhoto === undefined ? old?.photo || null : pendingPhoto,
    });
    if (!e.desc && !e.photo) { toast('Agregá una descripción o una foto'); return; }
  } else if (kind === 'insulin') {
    e.insulinType = form.insulinType.value; e.units = num(form.units.value);
    if (e.units == null) { toast('Indicá las unidades'); return; }
  } else {
    e.value = num(form.value.value);
    if (e.value == null) { toast('Indicá el valor de glucosa'); return; }
  }
  dropURL(e.id);
  await put(e);
  $('#form-dialog').close(); toast('Guardado'); refresh();
});

// =====================================================================
// 6. EVENTOS: "cuando pase X, hacé Y".
// elemento.addEventListener('click', funcion) = al tocar el elemento, corré
// la función. Acá se conectan los botones del HTML con el código de arriba.
// =====================================================================
// ---------- Eventos generales ----------
$$('.tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
$$('[data-open]').forEach((b) => b.addEventListener('click', () => openForm(b.dataset.open)));
document.addEventListener('click', async (ev) => {
  const ph = ev.target.closest('[data-photo]');
  if (ph) { ev.stopPropagation(); $('#photo-full').src = ph.src; $('#photo-dialog').showModal(); return; }
  const sv = ev.target.closest('[data-save]');
  if (sv) {
    const card = sv.closest('.pending-card'); const k = sv.dataset.save;
    const v = num($(`input[data-k=${k}]`, card).value);
    if (v == null) { toast('Ingresá un valor'); return; }
    const m = await getOne(card.dataset.id); m[k] = v; m.updated = Date.now(); await put(m);
    toast('Guardado'); refresh(); return;
  }
  const it = ev.target.closest('.item[data-id]');
  if (it) openForm(null, it.dataset.id);
});
$('#hist-date').addEventListener('change', renderHistorial);
const shiftDay = (n) => { const i = $('#hist-date'); const d = new Date(i.value + 'T12:00'); d.setDate(d.getDate() + n); i.value = toDateInput(d); renderHistorial(); };
$('#prev-day').addEventListener('click', () => shiftDay(-1));
$('#next-day').addEventListener('click', () => shiftDay(1));
$('#an-period').addEventListener('change', renderAnalisis);
$('#save-settings').addEventListener('click', () => {
  const lo = num($('#set-low').value), hi = num($('#set-high').value);
  if (lo == null || hi == null || lo >= hi) { toast('Revisá los valores'); return; }
  settings.low = lo; settings.high = hi; saveSettings(); toast('Rango guardado');
});

// =====================================================================
// 7. EXPORTAR / IMPORTAR
// CSV = planilla para el médico. JSON = copia completa (fotos incluidas).
// =====================================================================
// ---------- Exportar / importar ----------
function download(name, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('#export-csv').addEventListener('click', async () => {
  const es = (await all()).sort((a, b) => a.ts - b.ts);
  const head = ['fecha', 'hora', 'tipo', 'descripcion', 'comida', 'glucosa_previa', 'glucosa_actual', 'glucosa_1h', 'glucosa_2h', 'suba', 'carbohidratos_g', 'insulina_tipo', 'insulina_unidades', 'glucosa', 'factores', 'notas'];
  const q = (v) => (v == null ? '' : /[",\n;]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const lines = es.map((e) => [toDateInput(e.ts), fmtTime(e.ts), { meal: 'comida', insulin: 'insulina', reading: 'medicion' }[e.kind],
    e.desc, e.mealType, e.gBefore, e.gNow, e.g1h, e.g2h, e.kind === 'meal' ? mealRise(e) : null, e.carbs,
    e.insulinType, e.units, e.value, (e.tags || []).join(' | '), e.notes].map(q).join(','));
  download(`glucosa-${toDateInput(Date.now())}.csv`, new Blob(['﻿' + [head.join(','), ...lines].join('\n')], { type: 'text/csv' }));
});
const blobToDataURL = (b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
$('#export-json').addEventListener('click', async () => {
  const es = await all();
  const out = [];
  for (const e of es) out.push({ ...e, photo: e.photo ? await blobToDataURL(e.photo) : null });
  download(`glucosa-backup-${toDateInput(Date.now())}.json`, new Blob([JSON.stringify({ app: 'glucosa', version: VERSION, settings, entries: out })], { type: 'application/json' }));
});
$('#import-json').addEventListener('change', async (ev) => {
  const f = ev.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.app !== 'glucosa' || !Array.isArray(data.entries)) throw new Error('formato');
    for (const e of data.entries) {
      if (!e.id || !e.kind || typeof e.ts !== 'number') continue;
      if (typeof e.photo === 'string' && e.photo.startsWith('data:image/')) e.photo = await (await fetch(e.photo)).blob(); else e.photo = null;
      dropURL(e.id); await put(e);
    }
    if (data.settings) { Object.assign(settings, data.settings); saveSettings(); }
    toast(`Importados ${data.entries.length} registros`); refresh();
  } catch { toast('No pude leer ese archivo'); }
  ev.target.value = '';
});

// ---------- Inicio ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
setInterval(() => { if (current === 'inicio' && !$('#form-dialog').open) renderPending(); }, 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
show('inicio');
