'use strict';
/* Laptop Returns — return form + damage report in one place.
   Everything is stored on this device (IndexedDB). Nothing is uploaded anywhere;
   data only leaves the phone when you export and send it yourself. */

const JSPDF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';

const DAMAGE = [['bezel', 'Bezel cracks'], ['trackpad', 'Cracked trackpad'], ['screen', 'Cracked screen'], ['dent', 'Corner dent']];
const CONDITION = { good: 'Good', damaged: 'Damaged', review: 'Under review' };
const AGREEMENT = 'Upon signing this document, the laptop owner hereby agrees to the assessment and statements provided by the IT staff about the laptop’s condition. The owner further agrees to be responsible for any damage identified and will be charged for the necessary repairs.';

/* ---------- Small helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (self.crypto?.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const hasVal = v => String(v ?? '').trim() !== '';
const num = v => { const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : 0; };
const money = n => '$' + n.toFixed(2);
const assetId = r => (r.asset ? 'A000' + r.asset : '');
const yesNo = v => (v === 'yes' ? 'Yes' : v === 'no' ? 'No' : '—');
const listJoin = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function fmtDate(iso) {
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
const fmtLong = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

const svg = (body, sw = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  plus: svg('<path d="M12 5v14M5 12h14"/>', 2.4),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>', 2.4),
  chevron: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  check: svg('<path d="M5 12.5l4.5 4.5L19 7"/>', 2.8),
  camera: svg('<path d="M3 8.5A2 2 0 0 1 5 6.5h2.2l1.4-2h6.8l1.4 2H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.8"/>'),
  photo: svg('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M21 15.5l-5-5-9 9"/>'),
  scan: svg('<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 9.5v5M11 9.5v5M13.5 9.5v5M16 9.5v5"/>', 2),
  share: svg('<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v7A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16"/>', 2),
  copy: svg('<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2"/>', 1.9),
  note: svg('<path d="M5 7h14M5 12h14M5 17h9"/>', 2.6),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 2.4),
  building: svg('<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6M3 20h18"/>'),
  plug: svg('<path d="M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0z"/><path d="M12 17v4"/>'),
  cable: svg('<path d="M7 3v4M5 7h4v4a2 2 0 0 1-4 0z"/><path d="M7 13v2a5 5 0 0 0 10 0V9"/><path d="M15 3v2M19 3v2M14 5h6v3a3 3 0 0 1-6 0z"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>'),
  download: svg('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>', 2),
  tray: svg('<path d="M4 13l2.5-7h11L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13h4.5l1 2h5l1-2H20"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>', 2),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>', 2.2),
  bolt: svg('<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>', 1.9),
  keyboard: svg('<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9"/>', 2),
  person: svg('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c1-3.6 3.8-5.6 7-5.6s6 2 7 5.6"/>'),
  laptop: svg('<rect x="4.5" y="5" width="15" height="10.5" rx="1.5"/><path d="M2.5 18.5h19"/>'),
  list: svg('<path d="M10 6.5h10M10 12h10M10 17.5h10"/><path d="M3.5 6.5l1.4 1.4L7.5 5.3M3.5 12l1.4 1.4 2.6-2.6M3.5 17.5l1.4 1.4 2.6-2.6"/>'),
  shield: svg('<path d="M12 3l7 3v5.2c0 4.4-3 7.9-7 9.8-4-1.9-7-5.4-7-9.8V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>'),
  alert: svg('<path d="M10.3 4.3L2.7 18a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z"/><path d="M12 10v4M12 17.3v.2"/>'),
  dollar: svg('<circle cx="12" cy="12" r="9"/><path d="M14.8 9.4c-.5-1-1.6-1.6-2.8-1.6-1.6 0-2.8.9-2.8 2.1 0 2.9 5.8 1.5 5.8 4.4 0 1.2-1.3 2.2-3 2.2-1.3 0-2.5-.6-3-1.7M12 6.2v1.6M12 16.5v1.4"/>'),
  wrench: svg('<path d="M14.7 6.3a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3z"/><path d="M14.7 6.3L17.5 3.5a4.5 4.5 0 0 1 3 3l-2.8 2.8"/>'),
  tablet: svg('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><rect x="6" y="8" width="12" height="8" rx="1"/><path d="M19.5 2.5l-5 7"/>'),
  phone: svg('<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/>'),
  qr: svg('<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 18.5v2M20.5 14v2"/>'),
  pen: svg('<path d="M3.5 20.5c2.5-.6 3.6-4.6 5.6-4.6 1.8 0 1.2 3.6 3 3.6 1.5 0 2-1.8 3.4-1.8"/><path d="M14.5 3.5l3 3-7.2 7.2H7.3v-3z"/>'),
  bezel: svg('<rect x="3" y="4" width="18" height="13" rx="2"/><rect x="6.2" y="7" width="11.6" height="7" rx=".6"/><path d="M3 10.5l3.2.9M17.8 11.5l3.2 1.8"/>'),
  trackpad: svg('<rect x="5" y="3.5" width="14" height="17" rx="2.6"/><path d="M10 8l2 3-1.6 2 2.2 3.5"/>'),
  screen: svg('<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M13.5 4l-2.3 4.2 3 2-2.6 5.8M8 20h8"/>'),
  dent: svg('<path d="M20 4.5H9.5a5.5 5.5 0 0 0-5.5 5.5v9.5"/><path d="M4 14c2.8.2 5-1.4 5.6-4.6"/>'),
  done: '<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="26" fill="currentColor"/><path d="M17 28.5l7.5 7.5L39.5 21" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const DAMAGE_ICON = { bezel: ICON.bezel, trackpad: ICON.trackpad, screen: ICON.screen, dent: ICON.dent };

/* ---------- Settings (per device) ---------- */
const SETTINGS_KEY = 'laptop-returns.settings';
const DEFAULT_SETTINGS = { technician: '', org: '', cablePrice: '', adapterPrice: '' };
function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}
function storeSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode */ } }
let settings = loadSettings();

/* ---------- Storage: IndexedDB, with an in-memory fallback ---------- */
const db = (() => {
  const mem = new Map();
  let opening;
  const open = () => opening ||= new Promise(resolve => {
    try {
      const req = indexedDB.open('laptop-returns', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('reports', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  async function run(mode, fn) {
    const d = await open();
    if (!d) return null;
    return new Promise((resolve, reject) => {
      const t = d.transaction('reports', mode);
      const req = fn(t.objectStore('reports'));
      t.oncomplete = () => resolve(req.result);
      t.onerror = t.onabort = () => reject(t.error);
    });
  }
  return {
    async all() { const r = await run('readonly', s => s.getAll()); return r ?? [...mem.values()]; },
    async get(id) { const r = await run('readonly', s => s.get(id)); return r ?? mem.get(id); },
    async put(rep) { if ((await open()) === null) { mem.set(rep.id, rep); return; } await run('readwrite', s => s.put(rep)); },
    async del(id) { mem.delete(id); await run('readwrite', s => s.delete(id)); },
  };
})();
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

function newReport() {
  const now = new Date().toISOString();
  return {
    id: uid(), createdAt: now, updatedAt: now,
    studentName: '', asset: '', serial: '', loan: false, loanAsset: '',
    findMy: false, cable: null, cablePrice: '', adapter: null, adapterPrice: '',
    condition: null, damage: { bezel: false, trackpad: false, screen: false, dent: false }, other: '',
    possibleCost: '', finalCost: '', recommendations: '', technician: settings.technician,
    photos: [], signature: null, signedAt: null, exportedAt: null,
  };
}

/* Possible cost = damage repair only. Final cost = everything owed: repair + any missing charger/adapter.
   Final cost is calculated automatically unless the technician types a different amount. */
function totals(r) {
  const cable = r.cable === 'no' ? num(r.cablePrice) : 0;
  const adapter = r.adapter === 'no' ? num(r.adapterPrice) : 0;
  const repair = num(r.possibleCost);
  const calculated = repair + cable + adapter;
  const anything = hasVal(r.possibleCost) || r.cable === 'no' || r.adapter === 'no';
  const manual = hasVal(r.finalCost);
  return { cable, adapter, repair, calculated, anything, manual, final: manual ? num(r.finalCost) : calculated };
}
const loanId = r => (r.loan ? (r.loanAsset ? 'A000' + r.loanAsset : 'Yes (asset number not recorded)') : 'No loan');
function damageList(r) { return DAMAGE.filter(([k]) => r.damage[k]).map(([, t]) => t); }

/* Progress through the form. Sign-off is left out because some returns are signed on paper. */
function steps(r) {
  const damaged = r.condition === 'damaged' || r.condition === 'review';
  const t = totals(r);
  return [
    { key: 'details', label: 'Details', done: hasVal(r.studentName) && !!r.asset && hasVal(r.serial) && (!r.loan || !!r.loanAsset) },
    { key: 'checklist', label: 'Checklist', done: r.findMy && !!r.cable && !!r.adapter },
    { key: 'condition', label: 'Condition', done: !!r.condition },
    ...(damaged ? [
      { key: 'damage', label: 'Damage', done: damageList(r).length > 0 || hasVal(r.other) },
      { key: 'photos', label: 'Photos', done: r.photos.length > 0 },
    ] : []),
    { key: 'costs', label: 'Costs', done: r.condition === 'good' ? !(r.cable === 'no' || r.adapter === 'no') || t.final > 0 : t.final > 0 },
  ];
}

/* ---------- App state, saving, routing ---------- */
const app = $('#app');
let current = null;
let urls = [];
const objURL = blob => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
const revokeAll = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };

let saveTimer;
const queueSave = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); };
async function saveNow() {
  clearTimeout(saveTimer);
  if (!current) return;
  current.updatedAt = new Date().toISOString();
  try { await db.put(current); } catch (e) { console.error(e); toast('Couldn’t save on this device'); return; }
  // On a wide screen the list stays visible next to the form, so keep it up to date.
  if (isDesk() && $('#lists')) {
    const i = homeReports.findIndex(x => x.id === current.id);
    if (i >= 0) homeReports[i] = current; else homeReports.unshift(current);
    homeReports.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    renderLists();
  }
  pairSendTarget();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
window.addEventListener('pagehide', saveNow);

/* Wide screens (a PC or laptop) get two panes: the returns list on the left, the open return on
   the right. Phones and narrow windows keep the one-screen-at-a-time layout. */
const wide = matchMedia('(min-width: 1000px)');
let shellMode = null;
function shell() {
  const mode = wide.matches ? 'desk' : 'phone';
  if (mode !== shellMode) {
    shellMode = mode;
    app.className = mode === 'desk' ? 'desk' : '';
    app.innerHTML = mode === 'desk' ? '<aside id="side" class="desk-side" aria-label="Returns"></aside><div id="main" class="desk-main"></div>' : '';
  }
  return mode === 'desk';
}
const isDesk = () => shellMode === 'desk';
const sideEl = () => (isDesk() ? $('#side') : app);
const mainEl = () => (isDesk() ? $('#main') : app);

let updateReady = false;
async function reloadIfUpdated() {
  if (!updateReady || document.querySelector('dialog[open]') || cam.sid) return false;
  updateReady = false;
  await saveNow();
  location.reload();
  return true;
}

async function route() {
  if (await reloadIfUpdated()) return;
  await saveNow();
  const link = location.hash.match(/^#\/pair\/([A-Za-z0-9_-]{24})(?:\.([A-Za-z0-9_-]{43}))?$/);
  if (link) { current = null; shellMode = null; app.className = ''; renderPhoneCamera(link[1], link[2]); return; }
  stopPhoneCamera();
  const desk = shell();
  const m = location.hash.match(/^#\/r\/(.+)$/);
  if (m) {
    const r = await db.get(decodeURIComponent(m[1]));
    if (!r) { location.replace('#/'); return; }
    current = r;
    if (desk) await renderHome();
    renderReport(true);
  } else {
    current = null;
    await renderHome();
    if (desk) renderDeskEmpty();
  }
  pairSendTarget();
}
window.addEventListener('hashchange', route);
wide.addEventListener('change', () => { shellMode = null; route(); });

function renderDeskEmpty() {
  revokeAll();
  document.title = 'Laptop Returns';
  $('#main').innerHTML = `<div class="desk-empty"><div class="empty-icon">${ICON.laptop}</div>
    <p><strong>No return open</strong><br>Pick a return on the left, or start a new one.</p>
    <button class="btn btn-prominent" data-act="new">${ICON.plus}New Return</button></div>`;
}

/* ---------- Home ---------- */
let homeReports = [];
let homeQuery = '';
let homeFilter = 'all'; // all | open | sent

function installHint() {
  let dismissed = false;
  try { dismissed = localStorage.getItem('laptop-returns.hint') === '1'; } catch { /* ignore */ }
  if (!isIOS || isStandalone || dismissed) return '';
  return `<div class="hint"><div>Install it: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>. It opens like an app and works without internet.</div>
    <button class="icon-btn" data-act="hide-hint" aria-label="Hide tip">${ICON.close}</button></div>`;
}

const condClass = r => r.condition || 'none';
function returnRow(r) {
  const ids = [assetId(r) || 'No asset number', r.serial].filter(Boolean).join(' · ');
  const status = r.exportedAt ? '' : (CONDITION[r.condition] || 'Not assessed');
  return `<li class="swipe-row"><button type="button" class="swipe-delete" data-act="swipe-delete" data-id="${esc(r.id)}" tabindex="-1" aria-label="Delete return for ${esc(r.studentName || 'unnamed student')}">${ICON.trash}<span>Delete</span></button>
    <a class="row row-link return-row swipe-content${current?.id === r.id ? ' is-active' : ''}" href="#/r/${encodeURIComponent(r.id)}"${current?.id === r.id ? ' aria-current="page"' : ''}>
    <span class="row-badge-icon cond-${condClass(r)}" aria-hidden="true">${ICON.laptop}</span>
    <span class="row-main"><span class="row-title">${esc(r.studentName || 'Unnamed student')}</span>
      <span class="row-sub">${esc(ids)}</span></span>
    <span class="row-meta"><span class="row-date">${esc(fmtDate(r.updatedAt))}</span>
      ${r.exportedAt ? '<span class="pill pill-ok">Exported</span>' : `<span class="pill pill-cond-${condClass(r)}">${esc(status)}</span>`}</span>
    ${ICON.chevron}</a></li>`;
}

function renderLists() {
  const q = homeQuery.trim().toUpperCase();
  const match = r => !q || [r.studentName, assetId(r), r.serial, r.loan ? 'A000' + r.loanAsset : ''].some(v => String(v || '').toUpperCase().includes(q));
  const items = homeReports.filter(match);
  const open = homeFilter === 'sent' ? [] : items.filter(r => !r.exportedAt);
  const sent = homeFilter === 'open' ? [] : items.filter(r => r.exportedAt);
  const list = (title, arr) => arr.length
    ? `<section><h2 class="group-header">${title} <span class="count">${arr.length}</span></h2><ul class="group" role="list">${arr.map(returnRow).join('')}</ul></section>` : '';
  $('#lists').innerHTML = !homeReports.length
    ? `<div class="empty"><div class="empty-icon">${ICON.laptop}</div><p><strong>No returns yet</strong><br>Tap New Return when a student hands in their laptop.</p></div>`
    : open.length || sent.length ? list('In progress', open) + list('Exported', sent)
      : `<p class="empty-search">${homeQuery.trim() ? `No returns match “${esc(homeQuery.trim())}”.` : homeFilter === 'sent' ? 'Nothing exported yet.' : 'Nothing in progress.'}</p>`;
}

async function renderHome() {
  if (!isDesk()) revokeAll(); // on a wide screen the open return's photos are still showing
  const side = sideEl(), keep = side.scrollTop;
  homeReports = (await db.all()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const openCount = homeReports.filter(r => !r.exportedAt).length;
  if (!current) document.title = 'Laptop Returns';
  const sentCount = homeReports.length - openCount;
  const filterBtn = (k, t, n) => `<button type="button" role="radio" aria-checked="${homeFilter === k}" data-filter="${k}">${t}${n !== undefined ? ` <span class="seg-count">${n}</span>` : ''}</button>`;
  side.innerHTML = `
    <header class="home-head">
      <div class="home-title-row">
        <div><h1 class="large-title">Returns</h1>
          <p class="subtitle">${homeReports.length ? `${openCount} in progress · ${sentCount} exported` : 'Student laptop returns and damage reports'}</p></div>
        <button class="round-icon" data-act="settings" aria-label="Settings">${ICON.gear}</button>
      </div>
      <label class="search" for="search">${ICON.search}<input id="search" type="search" value="${esc(homeQuery)}" placeholder="Search name, asset or serial" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label>
      ${homeReports.length ? `<div class="seg full home-filter" role="radiogroup" aria-label="Show">${filterBtn('all', 'All')}${filterBtn('open', 'In progress', openCount)}${filterBtn('sent', 'Exported', sentCount)}</div>` : ''}
    </header>
    <main class="page">
      ${installHint()}
      <button class="btn btn-prominent btn-block" data-act="new">${ICON.plus}New Return</button>
      <div id="lists"></div>
    </main>`;
  renderLists();
  if (isDesk()) side.scrollTop = keep; else window.scrollTo(0, 0);
}

/* ---------- Report form ---------- */
const secHead = (step, icon, title, extra = '') =>
  `<h2 class="sec-head" ${step ? `data-step="${step}"` : ''}><span class="sec-icon">${icon}</span><span class="grow">${title}</span>${extra}${step ? `<span class="sec-done" title="Complete">${ICON.check}<span class="vh">Complete</span></span>` : ''}</h2>`;

const seg = (name, opts, val, labelledby) =>
  `<div class="seg" role="radiogroup" aria-labelledby="${labelledby}">${opts.map(([v, t]) =>
    `<button type="button" role="radio" aria-checked="${val === v}" data-seg="${name}" data-val="${v}" class="seg-${v}">${t}</button>`).join('')}</div>`;

const moneyField = (label, f, val, id) =>
  `<label class="row field" for="${id}"><span class="row-label">${label}</span><span class="prefix" aria-hidden="true">$</span>
   <input id="${id}" data-f="${f}" value="${esc(val)}" inputmode="decimal" placeholder="0.00" autocomplete="off" class="mono"></label>`;

function tagHTML(r) {
  const st = steps(r), done = st.filter(x => x.done).length, next = st.find(x => !x.done);
  const t = totals(r);
  const facts = [
    `<span><i class="dot cond-${condClass(r)}" aria-hidden="true"></i>${esc(CONDITION[r.condition] || 'Condition not set')}</span>`,
    t.manual || t.anything ? `<span>${money(t.final)}</span>` : '',
    r.loan ? `<span>Loan ${esc(r.loanAsset ? 'A000' + r.loanAsset : 'given')}</span>` : '',
  ].filter(Boolean).join('<span class="sep" aria-hidden="true">·</span>');
  const status = r.exportedAt ? `Exported ${fmtDate(r.exportedAt)}` : next ? `${done} of ${st.length} done` : 'Ready to export';
  const bar = `<span class="progress" role="progressbar" aria-label="Form progress" aria-valuemin="0" aria-valuemax="${st.length}" aria-valuenow="${done}"><span style="width:${(done / st.length) * 100}%"></span></span>`;
  const progress = next && !r.exportedAt
    ? `<button type="button" class="tag-progress" data-act="next-step" data-step-target="${next.key}" aria-label="${done} of ${st.length} done. Go to ${next.label}"><span>${status}</span>${bar}</button>`
    : `<div class="tag-progress"><span>${status}</span>${bar}</div>`;
  return `<div class="tag-name">${esc(r.studentName || 'New return')}</div>
    <div class="tag-ids">${esc([assetId(r), r.serial].filter(Boolean).join(' · ') || 'No asset or serial number yet')}</div>
    <div class="tag-facts">${facts}</div>
    ${progress}`;
}

function updateTag() {
  const tag = $('#tag');
  if (!tag || !current) return;
  tag.innerHTML = tagHTML(current);
  for (const s of steps(current)) $(`[data-step="${s.key}"]`)?.classList.toggle('is-done', s.done);
}

function sectionDetails(r) {
  return `<section>${secHead('details', ICON.person, 'Student and device')}<div class="group">
    <label class="row field" for="f-name"><span class="row-label">Student</span>
      <input id="f-name" data-f="studentName" value="${esc(r.studentName)}" placeholder="Full name" autocapitalize="words" autocomplete="off" enterkeyhint="next"></label>
    <div class="row field"><label class="row-label" for="f-asset">Asset no.</label><span class="prefix" aria-hidden="true">A000</span>
      <input id="f-asset" data-f="asset" value="${esc(r.asset)}" inputmode="numeric" pattern="[0-9]*" placeholder="1234" autocomplete="off" class="mono" enterkeyhint="next">
      <button type="button" class="scan-btn" data-act="scan" data-mode="asset" aria-label="Scan asset label with the camera">${ICON.scan}</button></div>
    <div class="row field"><label class="row-label" for="f-serial">Serial no.</label>
      <input id="f-serial" data-f="serial" value="${esc(r.serial)}" placeholder="C02XXXXXXXXX" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" class="mono" enterkeyhint="done">
      <button type="button" class="scan-btn" data-act="scan" data-mode="serial" aria-label="Scan serial number with the camera">${ICON.scan}</button></div>
    <label class="row" for="f-loan-switch"><span class="grow">Loan device given</span>
      <input id="f-loan-switch" type="checkbox" role="switch" class="switch" data-fb="loan" ${r.loan ? 'checked' : ''}></label>
    ${r.loan ? `<label class="row field" for="f-loan"><span class="row-label">Loan asset</span><span class="prefix" aria-hidden="true">A000</span>
      <input id="f-loan" data-f="loanAsset" value="${esc(r.loanAsset)}" inputmode="numeric" pattern="[0-9]*" placeholder="1234" autocomplete="off" class="mono" aria-label="Loan asset number after A000"></label>` : ''}
  </div><p class="group-footer">Type only the digits after A000, or tap ${ICON.scan.replace('<svg', '<svg class="inline-icon"')} to scan with the camera.</p></section>`;
}

function sectionChecklist(r) {
  const opts = [['yes', 'Returned'], ['no', 'Missing']];
  return `<section>${secHead('checklist', ICON.list, 'Return checklist')}<div class="group">
    <label class="row" for="f-findmy"><span class="grow">Find My removed<span class="row-hint">Unlinked from the student’s account</span></span>
      <input id="f-findmy" type="checkbox" role="switch" class="switch" data-fb="findMy" ${r.findMy ? 'checked' : ''}></label>
    <div class="row"><span class="grow" id="l-cable">Charging cable</span>${seg('cable', opts, r.cable, 'l-cable')}</div>
    ${r.cable === 'no' ? moneyField('Cable price', 'cablePrice', r.cablePrice, 'f-cable-price') : ''}
    <div class="row"><span class="grow" id="l-adapter">Power adapter</span>${seg('adapter', opts, r.adapter, 'l-adapter')}</div>
    ${r.adapter === 'no' ? moneyField('Adapter price', 'adapterPrice', r.adapterPrice, 'f-adapter-price') : ''}
  </div></section>`;
}

function sectionCondition(r) {
  return `<section>${secHead('condition', ICON.shield, '<span id="l-cond">Laptop condition</span>')}
    <div class="cond-grid" role="radiogroup" aria-labelledby="l-cond">
      ${Object.entries(CONDITION).map(([k, t]) => `<button type="button" role="radio" aria-checked="${r.condition === k}" data-seg="condition" data-val="${k}" class="cond-card cond-${k}">
        <i class="dot cond-${k}" aria-hidden="true"></i><span>${t}</span></button>`).join('')}
    </div></section>`;
}

function sectionDamage(r) {
  if (r.condition === 'good') return '';
  return `<section>${secHead('damage', ICON.alert, 'Damage found')}
    <div class="tile-grid">${DAMAGE.map(([k, t]) => `<button type="button" class="tile" role="checkbox" aria-checked="${!!r.damage[k]}" data-dmg="${k}">
      <span class="tile-icon">${DAMAGE_ICON[k]}</span><span class="tile-label">${t}</span><span class="tile-check">${ICON.check}</span></button>`).join('')}</div>
    <div class="group" style="margin-top:10px"><div class="row"><textarea data-f="other" rows="3" aria-label="Other damage or comments" placeholder="Other damage or comments: keyboard, casing, ports, hinges…">${esc(r.other)}</textarea></div></div>
  </section>`;
}

function sectionPhotos(r) {
  return `<section id="sec-photos">${secHead(r.condition === 'good' ? '' : 'photos', ICON.camera, 'Photos', r.photos.length ? `<span class="sec-count">${r.photos.length}</span>` : '')}
    <div class="group"><div class="photo-grid">
    ${r.photos.map((p, i) => `<button type="button" class="thumb" data-act="photo" data-id="${p.id}" aria-label="Photo ${i + 1}${p.caption ? ': ' + esc(p.caption) : ''}">
      <img src="${objURL(p.blob)}" alt="">${p.caption ? `<span class="note-dot">${ICON.note}</span>` : ''}</button>`).join('')}
    <label class="thumb add">${ICON.camera}<span>Take photo</span><input type="file" accept="image/*" capture="environment" data-photo-input class="vh"></label>
    <label class="thumb add">${ICON.photo}<span>${finePointer() ? 'From computer' : 'Library'}</span><input type="file" accept="image/*" multiple data-photo-input class="vh"></label>
    ${finePointer() ? `<button type="button" class="thumb add" data-act="pair">${ICON.phone}<span>${pair.sid ? 'Phone linked' : 'From phone'}</span></button>` : ''}
  </div></div><p class="group-footer">${r.photos.length ? 'Tap a photo to add a note or remove it.' : 'Photograph each area of damage. Photos go into the PDF.'}</p></section>`;
}

function costBreakdown(r) {
  const t = totals(r);
  if (t.manual) return `Changed by hand. Calculated amount: ${money(t.calculated)}.`;
  const parts = [`damage ${money(t.repair)}`];
  if (r.cable === 'no') parts.push(`cable ${money(t.cable)}`);
  if (r.adapter === 'no') parts.push(`adapter ${money(t.adapter)}`);
  return `Worked out for you: ${parts.join(' + ')}. Type over it if the final price is different.`;
}
const finalShown = r => { const t = totals(r); return t.manual ? r.finalCost : (t.anything ? t.calculated.toFixed(2) : ''); };

function sectionCosts(r) {
  const t = totals(r);
  return `<section>${secHead('costs', ICON.dollar, 'Costs')}<div class="group">
    ${moneyField('Possible cost', 'possibleCost', r.possibleCost, 'f-possible')}
    <label class="row field final-row" for="f-final"><span class="row-label">Final cost</span><span class="prefix" aria-hidden="true">$</span>
      <input id="f-final" data-f="finalCost" value="${esc(finalShown(r))}" inputmode="decimal" placeholder="0.00" autocomplete="off" class="mono" aria-describedby="cost-hint"></label>
    <button type="button" class="row center" data-act="reset-final" id="reset-final"${t.manual ? '' : ' hidden'}>Use Calculated Amount</button>
  </div><p class="group-footer">Possible cost is the damage repair only. <span id="cost-hint" aria-live="polite">${esc(costBreakdown(r))}</span></p></section>`;
}
function updateCosts(typingInFinal = false) {
  const r = current, fin = $('#f-final');
  if (!fin) return;
  if (!typingInFinal) fin.value = finalShown(r);
  $('#cost-hint').textContent = costBreakdown(r);
  $('#reset-final').hidden = !totals(r).manual;
}

function sectionTech(r) {
  return `<section>${secHead('', ICON.wrench, 'Technician')}<div class="group">
    <div class="row"><textarea data-f="recommendations" rows="3" aria-label="Technician’s recommendations" placeholder="Recommendations, e.g. replace top case, send for screen repair…">${esc(r.recommendations)}</textarea></div>
    <label class="row field" for="f-tech"><span class="row-label">Technician</span>
      <input id="f-tech" data-f="technician" value="${esc(r.technician)}" placeholder="Your name" autocapitalize="words" autocomplete="off"></label>
  </div></section>`;
}

/* A computer with a mouse or pen gets a second button for a pen tablet (e.g. XP-Pen). */
const finePointer = () => matchMedia('(any-pointer: fine)').matches;
function sectionSign(r) {
  const penBtn = finePointer() ? `<button type="button" class="row center" data-act="sign-pen">${ICON.tablet.replace('<svg', '<svg class="inline-icon"')}${r.signature ? 'Sign Again with Pen Tablet' : 'Sign with Pen Tablet'}</button>` : '';
  return `<section>${secHead('', ICON.pen, 'Student sign-off', '<span class="sec-optional">Optional</span>')}<div class="group">
    <div class="row"><p class="agreement">${AGREEMENT}</p></div>
    ${r.signature
      ? `<div class="row"><img class="sig-preview" src="${r.signature}" alt="Student signature"></div>
         <div class="row"><span class="grow">Signed</span><span class="value">${fmtLong(r.signedAt)}</span></div>
         <button type="button" class="row center" data-act="sign">Sign Again</button>`
      : `<button type="button" class="row center" data-act="sign">${ICON.pen.replace('<svg', '<svg class="inline-icon"')}Add Student Signature</button>`}
    ${penBtn}
  </div><p class="group-footer">Skip this if the student signs the printed form.${penBtn ? ' A pen tablet such as an XP-Pen works once its normal driver is installed. No pairing needed.' : ''}</p></section>`;
}

function renderReport(top = false) {
  const r = current;
  const y = window.scrollY;
  revokeAll();
  document.title = (r.studentName || 'New Return') + ' · Laptop Returns';
  mainEl().innerHTML = `
    <header class="nav bordered"><div class="nav-inner">
      <a class="back" href="#/">${ICON.back}<span>Returns</span></a>
      <span class="nav-title" id="nav-title">${esc(r.studentName || 'New Return')}</span>${pairChip()}</div></header>
    <main class="page with-toolbar">
      <section class="tag-card" id="tag" aria-label="Return summary">${tagHTML(r)}</section>
      ${sectionDetails(r)}${sectionChecklist(r)}${sectionCondition(r)}${sectionDamage(r)}${sectionPhotos(r)}${sectionCosts(r)}${sectionTech(r)}${sectionSign(r)}
      <section style="margin-top:32px"><div class="group"><button type="button" class="row destructive" data-act="delete">Delete Return</button></div></section>
    </main>
    <footer class="toolbar"><div class="toolbar-inner">
      <button type="button" class="btn btn-gray" data-act="glpi">${ICON.copy}Copy for GLPI</button>
      <button type="button" class="btn btn-prominent" data-act="export">${ICON.share}Export</button>
    </div></footer>`;
  for (const s of steps(r)) $(`[data-step="${s.key}"]`)?.classList.toggle('is-done', s.done);
  window.scrollTo(0, top ? 0 : y);
}

/* ---------- Swipe left on a return in the list to delete it ---------- */
const SWIPE_W = 92;
let swipe = null, swallowClick = false;
function closeSwipes(except) {
  $$('.swipe-row.open').forEach(li => { if (li !== except) { li.classList.remove('open'); li.querySelector('.swipe-content').style.transform = ''; } });
}
app.addEventListener('pointerdown', e => {
  const c = e.target.closest('.swipe-content');
  if (!c || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const li = c.parentElement;
  swipe = { li, c, x0: e.clientX, y0: e.clientY, base: li.classList.contains('open') ? -SWIPE_W : 0, x: 0, dragging: false, id: e.pointerId };
});
app.addEventListener('pointermove', e => {
  if (!swipe || e.pointerId !== swipe.id) return;
  const dx = e.clientX - swipe.x0, dy = e.clientY - swipe.y0;
  if (!swipe.dragging) {
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      swipe.dragging = true;
      swipe.li.classList.add('swiping');
      try { swipe.c.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      swipe.c.style.transition = 'none';
      closeSwipes(swipe.li);
    } else if (Math.abs(dy) > 10) { swipe = null; return; } else return;
  }
  swipe.x = Math.min(0, Math.max(-swipe.li.clientWidth, swipe.base + dx));
  swipe.c.style.transform = `translateX(${swipe.x}px)`;
});
function endSwipe(e) {
  if (!swipe || e.pointerId !== swipe.id) return;
  const s = swipe; swipe = null;
  if (!s.dragging) return;
  setTimeout(() => s.li.classList.remove('swiping'), 260);
  swallowClick = true; setTimeout(() => { swallowClick = false; }, 400);
  s.c.style.transition = '';
  const full = s.x < -s.li.clientWidth * 0.55, open = s.x < -SWIPE_W / 2;
  s.li.classList.toggle('open', open || full);
  s.c.style.transform = open || full ? `translateX(${-SWIPE_W}px)` : '';
  if (full) deleteFromList(s.li.querySelector('.swipe-delete').dataset.id);
}
app.addEventListener('pointerup', endSwipe);
app.addEventListener('pointercancel', endSwipe);
app.addEventListener('click', e => {
  const c = e.target.closest('.swipe-content');
  if (!c) { if (!e.target.closest('.swipe-delete')) closeSwipes(); return; }
  // After a swipe, or tapping a row that's slid open, don't open the return.
  if (swallowClick) { e.preventDefault(); e.stopPropagation(); swallowClick = false; return; } // the click a swipe leaves behind
  if (c.parentElement.classList.contains('open')) { e.preventDefault(); e.stopPropagation(); closeSwipes(); } // tap an open row to close it
}, true);

async function deleteFromList(id) {
  const r = homeReports.find(x => x.id === id);
  const ok = await confirmSheet({ title: `Delete ${r?.studentName ? r.studentName + '’s return' : 'this return'}?`, message: 'The form, photos and signature will be removed from this device. This can’t be undone.', confirm: 'Delete Return', destructive: true });
  if (!ok) { closeSwipes(); return; }
  await db.del(id);
  toast('Return deleted');
  if (current?.id === id) { current = null; location.hash = '#/'; return; }
  await renderHome();
}

/* ---------- Events ---------- */
app.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'search') { homeQuery = t.value; renderLists(); return; }
  if (t.dataset.remote) { remoteFieldInput(t); return; }
  const f = t.dataset.f;
  if (!current || !f) return;
  let v = t.value;
  // Text that arrives in one go (Scan Text, AutoFill, paste) gets the smart clean-up so only the
  // number is kept. Normal typing, one character at a time, is left alone apart from capitals.
  const bulk = v.length - String(current[f] ?? '').length > 1;
  if (f === 'asset' || f === 'loanAsset') {
    const clean = bulk ? cleanAsset(v) : v.replace(/^A0*/i, '').replace(/\D/g, '');
    if (bulk && !clean) toast('No A000 number found in that. Try scanning again or type it.');
    if (clean !== v) t.value = clean;
    v = clean;
  } else if (f === 'serial') {
    const clean = bulk ? cleanSerial(v) : v.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (bulk && !clean) toast('No serial number found in that. Try scanning again or type it.');
    if (clean !== v) { const pos = t.selectionStart; t.value = clean; try { t.setSelectionRange(pos, pos); } catch { /* ignore */ } }
    v = clean;
  }
  current[f] = v;
  if (f === 'studentName') { $('#nav-title').textContent = v || 'New Return'; document.title = (v || 'New Return') + ' · Laptop Returns'; }
  if (/Price|Cost/.test(f)) updateCosts(f === 'finalCost');
  updateTag();
  queueSave();
});
app.addEventListener('focusout', e => { if (current && e.target.id === 'f-final') updateCosts(); });

app.addEventListener('change', e => {
  const t = e.target;
  if (!current) return;
  if (t.dataset.fb) {
    current[t.dataset.fb] = t.checked;
    queueSave();
    if (t.dataset.fb === 'loan') { renderReport(); if (t.checked) $('#f-loan')?.focus(); else $('#f-loan-switch')?.focus(); }
    else updateTag();
  }
  if (t.matches('[data-photo-input]')) { const files = [...t.files]; t.value = ''; addPhotos(files); }
});

app.addEventListener('click', async e => {
  const fb = e.target.closest('[data-filter]');
  if (fb) {
    homeFilter = fb.dataset.filter;
    $$('[data-filter]').forEach(x => x.setAttribute('aria-checked', String(x === fb)));
    renderLists();
    return;
  }
  const b = e.target.closest('[data-act],[data-seg],[data-dmg]');
  if (!b) return;
  if (b.dataset.seg) {
    const k = b.dataset.seg, v = b.dataset.val;
    current[k] = current[k] === v ? null : v;
    if (k === 'cable' && current.cable === 'no' && !hasVal(current.cablePrice)) current.cablePrice = settings.cablePrice;
    if (k === 'adapter' && current.adapter === 'no' && !hasVal(current.adapterPrice)) current.adapterPrice = settings.adapterPrice;
    queueSave();
    renderReport();
    $(`[data-seg="${k}"][data-val="${v}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (b.dataset.dmg) {
    const k = b.dataset.dmg;
    current.damage[k] = !current.damage[k];
    b.setAttribute('aria-checked', current.damage[k]);
    updateTag();
    queueSave();
    return;
  }
  switch (b.dataset.act) {
    case 'new': { const r = newReport(); await db.put(r); location.hash = '#/r/' + encodeURIComponent(r.id); break; }
    case 'settings': openSettings(); break;
    case 'hide-hint': try { localStorage.setItem('laptop-returns.hint', '1'); } catch { /* ignore */ } b.closest('.hint').remove(); break;
    case 'scan': openScanner(b.dataset.mode); break;
    case 'swipe-delete': deleteFromList(b.dataset.id); break;
    case 'app-scanner': hideCoach(); openScanner(b.dataset.mode); break;
    case 'hide-coach': hideCoach(); break;
    case 'photo': openPhoto(b.dataset.id); break;
    case 'sign': openSignature(); break;
    case 'sign-pen': openSignature(true); break;
    case 'pair': openPairSheet(); break;
    case 'next-step': $(`[data-step="${b.dataset.stepTarget}"]`)?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }); break;
    case 'reset-final': current.finalCost = ''; queueSave(); updateCosts(); updateTag(); toast('Final cost recalculated'); break;
    case 'glpi': copyText(glpiText(current)).then(ok => toast(ok ? 'Copied. Paste it into the GLPI ticket.' : 'Couldn’t copy on this device')); break;
    case 'export': exportReport(b); break;
    case 'delete': {
      const ok = await confirmSheet({ title: 'Delete this return?', message: 'The form, photos and signature will be removed from this device. This can’t be undone.', confirm: 'Delete Return', destructive: true });
      if (ok) { const id = current.id; current = null; await db.del(id); location.hash = '#/'; toast('Return deleted'); }
      break;
    }
  }
});


/* ---------- Toast, sheets ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

function sheet(html, onClose, cls = 'sheet') {
  const d = document.createElement('dialog');
  d.className = cls;
  d.innerHTML = html;
  document.body.append(d);
  d.addEventListener('close', () => { d.remove(); onClose?.(d.returnValue); });
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.showModal();
  return d;
}

function confirmSheet({ title, message, confirm, destructive }) {
  return new Promise(resolve => {
    const d = sheet(`<div class="sheet-body alert"><h2>${esc(title)}</h2>${message ? `<p>${esc(message)}</p>` : ''}
      <div class="sheet-actions"><button class="btn ${destructive ? 'btn-destructive' : 'btn-prominent'} btn-block" data-ok>${esc(confirm)}</button>
      <button class="btn btn-gray btn-block" data-cancel>Cancel</button></div></div>`, v => resolve(v === 'ok'));
    d.querySelector('[data-ok]').onclick = () => d.close('ok');
    d.querySelector('[data-cancel]').onclick = () => d.close('');
    d.querySelector('[data-cancel]').focus();
  });
}

/* ---------- Settings ---------- */
async function openSettings() {
  const all = await db.all();
  const sent = all.filter(r => r.exportedAt);
  // Scanner models count as ready if they're loaded, or already saved on this phone.
  let saved = false;
  try {
    const libs = await caches.open('laptop-returns-libs-v1');
    saved = (await Promise.all(['fast', 'det', 'big'].map(k => libs.match(OCR_MODELS[k].model)))).every(Boolean);
  } catch { /* storage unavailable */ }
  const scannerReady = () => saved || !!(ocrModels.fast && ocrModels.det && ocrModels.big);
  const tile = (icon, color) => `<span class="set-icon" style="background:${color}">${icon}</span>`;
  const d = sheet(`<div class="sheet-body settings">
    <div class="sheet-head"><span></span><h2>Settings</h2><button class="link strong" data-done>Done</button></div>

    <h3 class="group-header">Used on every new return and the PDF</h3><div class="group">
      <label class="row field set-row" for="s-tech">${tile(ICON.person, '#0A84FF')}<span class="row-label">Technician</span><input id="s-tech" value="${esc(settings.technician)}" placeholder="Your name" autocapitalize="words" autocomplete="name"></label>
      <label class="row field set-row" for="s-org">${tile(ICON.building, '#5E5CE6')}<span class="row-label">School</span><input id="s-org" value="${esc(settings.org)}" placeholder="School name" autocapitalize="words"></label>
    </div>

    <h3 class="group-header">Prices when an item isn’t returned</h3><div class="group">
      <label class="row field set-row" for="s-cable">${tile(ICON.cable, '#FF9F0A')}<span class="row-label">Charging cable</span><span class="set-money"><span aria-hidden="true">$</span><input id="s-cable" value="${esc(settings.cablePrice)}" inputmode="decimal" placeholder="0.00" class="mono"></span></label>
      <label class="row field set-row" for="s-adapter">${tile(ICON.plug, '#30B158')}<span class="row-label">Power adapter</span><span class="set-money"><span aria-hidden="true">$</span><input id="s-adapter" value="${esc(settings.adapterPrice)}" inputmode="decimal" placeholder="0.00" class="mono"></span></label>
    </div>
    <p class="group-footer">Filled in for you when Charging cable or Power adapter is set to Missing.</p>

    <h3 class="group-header">Storage</h3><div class="group">
      <div class="row set-row">${tile(ICON.tray, '#8E8E93')}<span class="grow">Returns on this device</span><span class="value">${all.length}</span></div>
      <div class="row set-row">${tile(ICON.scan, '#0A84FF')}<span class="grow">Scanner<span class="row-hint" id="s-scan-note">${scannerReady() ? 'Downloaded and works offline' : 'Downloads the first time you scan (about 105 MB)'}</span></span>
        ${scannerReady() ? `<span class="value">Ready</span>` : `<button type="button" class="pill-btn" data-dl>${ICON.download}Get</button>`}</div>
      ${sent.length ? `<button type="button" class="row set-row destructive-row" data-clear-sent>${tile(ICON.trash, '#FF3B30')}<span class="grow">Delete exported returns</span><span class="value">${sent.length}</span></button>` : ''}
    </div>

    <div class="privacy-note">${ICON.lock}<p>Everything is saved only on this device. Nothing is uploaded until you export a report and send it yourself. A linked phone sends photos straight to this computer, or locked with a secret key that only the two devices know.</p></div>
  </div>`, () => {
    settings = {
      technician: $('#s-tech', d).value.trim(), org: $('#s-org', d).value.trim(),
      cablePrice: $('#s-cable', d).value.trim(), adapterPrice: $('#s-adapter', d).value.trim(),
    };
    storeSettings();
  });
  $('[data-done]', d).onclick = () => d.close();
  const dl = $('[data-dl]', d);
  if (dl) dl.onclick = async () => {
    const note = $('#s-scan-note', d);
    dl.disabled = true; dl.textContent = '…';
    try {
      await getPaddle(p => { note.textContent = `Downloading… ${Math.round(p * 100)}% (1 of 2)`; });
      await getModel('big', p => { note.textContent = `Downloading… ${Math.round(p * 100)}% (2 of 2)`; });
      note.textContent = 'Downloaded and works offline';
      dl.outerHTML = '<span class="value">Ready</span>';
    } catch (e) {
      console.error(e);
      note.textContent = 'Couldn’t download. Check the internet connection and try again.';
      dl.disabled = false; dl.innerHTML = `${ICON.download}Get`;
    }
  };
  const cs = $('[data-clear-sent]', d);
  if (cs) cs.onclick = async () => {
    const ok = await confirmSheet({ title: `Delete ${sent.length} exported return${sent.length > 1 ? 's' : ''}?`, message: 'Returns you’ve already exported are removed from this device, with their photos and signatures. Returns in progress are kept. This can’t be undone.', confirm: 'Delete', destructive: true });
    if (!ok) return;
    for (const r of sent) await db.del(r.id);
    d.close();
    toast(`${sent.length} exported return${sent.length > 1 ? 's' : ''} deleted`);
    if (current && sent.some(x => x.id === current.id)) { current = null; location.hash = '#/'; }
    else if (!current || isDesk()) renderHome();
  };
}

/* ---------- Photos ---------- */
async function compressImage(file, max = 1600, quality = 0.82) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.drawImage(img, 0, 0, w, h);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', quality));
    return { blob, w, h };
  } finally { URL.revokeObjectURL(url); }
}

async function addPhotos(files) {
  if (!files.length) return;
  const r = current;
  let added = 0;
  for (const f of files) {
    try { const { blob, w, h } = await compressImage(f); r.photos.push({ id: uid(), blob, w, h, caption: '' }); added++; }
    catch (e) { console.error(e); }
  }
  if (current !== r) return;
  await saveNow();
  renderReport();
  toast(added ? (added === 1 ? 'Photo added' : `${added} photos added`) : 'Couldn’t open that photo');
}

function openPhoto(id) {
  const r = current, p = r.photos.find(x => x.id === id);
  if (!p) return;
  const n = r.photos.indexOf(p) + 1;
  const url = URL.createObjectURL(p.blob);
  const d = sheet(`<div class="sheet-body">
    <div class="sheet-head"><span></span><h2>Photo ${n} of ${r.photos.length}</h2><button class="link strong" data-done>Done</button></div>
    <img class="sheet-photo" src="${url}" alt="Damage photo ${n}">
    <h3 class="group-header">Note</h3>
    <div class="group"><div class="row"><textarea id="p-cap" rows="2" aria-label="Photo note" placeholder="e.g. crack along the bottom-left of the screen">${esc(p.caption)}</textarea></div></div>
    <div class="group" style="margin-top:24px"><button class="row destructive" data-del>Delete Photo</button></div>
  </div>`, async v => {
    URL.revokeObjectURL(url);
    if (v === 'delete') r.photos = r.photos.filter(x => x.id !== id);
    else p.caption = $('#p-cap', d).value.trim();
    if (current === r) { await saveNow(); renderReport(); }
  });
  $('[data-done]', d).onclick = () => d.close('done');
  $('[data-del]', d).onclick = () => d.close('delete');
}

/* ---------- Signature ----------
   Works with a finger, a mouse, or a pen tablet. A pen tablet (XP-Pen, Wacom…) shows up in the
   browser as a "pen" pointer that reports how hard it's pressed, so lines get thicker with pressure.
   No special software is needed beyond the tablet's own driver. */
const SIG_W = 2.6;
const penWidth = e => (e.pointerType === 'pen' && e.pressure > 0 ? 0.9 + Math.min(1, e.pressure) * 3.6 : SIG_W);
function openSignature(penMode = false) {
  if (penMode) { openPenSignature(); return; }
  const r = current;
  const d = sheet(`<div class="sheet-body sig-sheet${penMode ? ' pen-mode' : ''}">
    <div class="sheet-head"><button class="link" data-cancel>Cancel</button><h2>${penMode ? 'Sign with Pen Tablet' : 'Student Signature'}</h2><button class="link strong" data-save>Done</button></div>
    <div class="sig-wrap">
      <p class="agreement">${AGREEMENT}</p>
      <div class="sig-col">
        ${penMode ? `<div class="pen-status" data-pen-status role="status">${ICON.tablet}<span><strong>Waiting for the pen.</strong> Touch the tablet with the pen and sign in the white box.</span></div>` : ''}
        <div class="sig-pad"><canvas role="img" aria-label="Signature pad. Sign with ${penMode ? 'the pen' : 'your finger, a mouse or a pen'}."></canvas><span class="sig-line">Sign above the line</span></div>
        <button class="link" data-clear>Clear</button>
      </div>
    </div>
  </div>`, null, penMode ? 'sheet sheet-wide' : 'sheet');
  const c = $('canvas', d), ctx = c.getContext('2d');
  // The signature is kept as strokes (lists of points with a line width), so it can be redrawn
  // whenever the pad changes size, e.g. when the phone is turned to landscape.
  let drawing = false, strokes = [], padW = 0, padH = 0, sawPen = false, sawMouse = false;
  const line = (a, b) => {
    ctx.lineWidth = (a.w + b.w) / 2;
    ctx.beginPath(); ctx.moveTo(a.x + padW / 2, a.y + padH / 2); ctx.lineTo(b.x + padW / 2, b.y + padH / 2); ctx.stroke();
  };
  const paint = () => {
    const rect = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (!rect.width || !rect.height) return;
    padW = rect.width; padH = rect.height;
    c.width = Math.round(rect.width * dpr); c.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
    // Points are stored relative to the pad's centre, so the signature stays centred.
    for (const st of strokes) {
      if (st.length === 1) line(st[0], { ...st[0], x: st[0].x + 0.1 });
      for (let i = 1; i < st.length; i++) line(st[i - 1], st[i]);
    }
  };
  const repaintIfResized = () => {
    const rect = c.getBoundingClientRect();
    if (Math.abs(rect.width - padW) > 0.5 || Math.abs(rect.height - padH) > 0.5) paint();
  };
  requestAnimationFrame(paint);
  setTimeout(repaintIfResized, 60);
  // Watch for the pad changing size (turning the phone), with rotate/resize events as a backup.
  const ro = new ResizeObserver(repaintIfResized);
  ro.observe(c);
  const onTurn = () => setTimeout(repaintIfResized, 120);
  window.addEventListener('resize', onTurn);
  window.addEventListener('orientationchange', onTurn);
  d.addEventListener('close', () => { ro.disconnect(); window.removeEventListener('resize', onTurn); window.removeEventListener('orientationchange', onTurn); });
  const status = $('[data-pen-status]', d);
  const setStatus = () => {
    if (!status) return;
    if (sawPen) { status.classList.add('ok'); status.lastElementChild.innerHTML = '<strong>Pen connected.</strong> Press harder for a thicker line.'; }
    else if (sawMouse) { status.classList.add('warn'); status.lastElementChild.innerHTML = '<strong>Drawing like a mouse.</strong> If the lines don’t get thicker when you press, open the XP-Pen app and turn on <strong>Windows Ink</strong>.'; }
  };
  // The pen can be seen before it touches: hovering over the pad is enough to say it's working.
  c.addEventListener('pointerover', e => { if (e.pointerType === 'pen' && !sawPen) { sawPen = true; setStatus(); } });
  // A stroke can't start on a stale surface: check the size first.
  c.addEventListener('pointerdown', repaintIfResized, true);
  const pt = e => { const b = c.getBoundingClientRect(); return { x: e.clientX - b.left - b.width / 2, y: e.clientY - b.top - b.height / 2, w: penWidth(e) }; };
  c.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'pen') sawPen = true; else if (e.pointerType === 'mouse') sawMouse = true;
    setStatus();
    drawing = true; e.preventDefault();
    strokes.push([pt(e)]);
    try { c.setPointerCapture(e.pointerId); } catch { /* keep drawing even if capture isn't allowed */ }
  });
  c.addEventListener('pointermove', e => {
    if (!drawing) return;
    const st = strokes[strokes.length - 1], evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      const q = pt(ev), prev = st[st.length - 1];
      q.w = prev.w * 0.6 + q.w * 0.4; // smooth sudden pressure jumps
      st.push(q); line(prev, q);
    }
  });
  const end = () => { drawing = false; };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  $('[data-clear]', d).onclick = () => { strokes = []; paint(); };
  $('[data-cancel]', d).onclick = () => d.close();
  $('[data-save]', d).onclick = async () => {
    if (strokes.length) {
      r.signature = c.toDataURL('image/png');
      r.signedAt = new Date().toISOString();
      if (current === r) { await saveNow(); renderReport(); }
      toast('Signature saved');
    }
    d.close();
  };
}

/* ---------- Phone camera: take photos on a phone, they land in the return open on the computer ----------
   The computer shows a QR code. It holds a private link and a secret key that only the phone and the
   computer ever see (the key sits after the # in the link, which browsers never send to any server).
   - First choice: a direct, encrypted phone-to-computer connection (WebRTC). Photos and numbers go
     straight across and never touch any server.
   - Backup, when the Wi-Fi blocks direct connections: they go through Firebase, but locked with the
     secret key first, so Firebase only ever holds unreadable data. It is deleted as soon as it arrives.
   Firebase is also used for the short "hello" that lets the two devices find each other, also locked.
   When the computer page closes or you press Disconnect, everything for that link is deleted. */
const PAIR_DB = (() => { try { return localStorage.getItem('laptop-returns.pair-db'); } catch { return null; } })()
  || 'https://returns-website-default-rtdb.europe-west1.firebasedatabase.app';
const PAIR_KEY = 'laptop-returns.pair';
const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }]; // only helps the devices find each other's network address
const pairURL = (sid, sub = '') => `${PAIR_DB}/pair/${sid}${sub}.json`;
const pairSend = (sid, sub, method, body) =>
  fetch(pairURL(sid, sub), { method, body: body === undefined ? undefined : JSON.stringify(body), keepalive: method === 'DELETE' })
    .then(res => { if (!res.ok) throw new Error('Firebase ' + res.status); return res; });
const SERVER_TIME = { '.sv': 'timestamp' };

/* Base64 that's safe in links, done in pieces so big photos don't overflow. */
function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const randomB64 = n => toB64(crypto.getRandomValues(new Uint8Array(n)));
const newPairId = () => randomB64(18); // 24 characters

/* Lock and unlock with the shared secret key (AES-GCM, built into every modern browser). */
const importPairKey = k => crypto.subtle.importKey('raw', fromB64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
  return toB64(iv) + '.' + toB64(new Uint8Array(ct));
}
async function unseal(key, s) {
  const [iv, ct] = String(s || '').split('.');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(ct));
  return JSON.parse(new TextDecoder().decode(pt));
}

/* Parse Firebase's live stream events into simple { path, value } updates. */
function streamUpdates(e) {
  let m; try { m = JSON.parse(e.data); } catch { return []; }
  if (!m || typeof m.path !== 'string') return [];
  const base = m.path.split('/').filter(Boolean);
  if (e.type === 'put') return [{ path: base, value: m.data }];
  return Object.entries(m.data || {}).map(([k, v]) => ({ path: [...base, ...k.split('/').filter(Boolean)], value: v }));
}
function listen(url, onUpdate, onCancel) {
  const es = new EventSource(url);
  const h = e => { for (const u of streamUpdates(e)) onUpdate(u.path, u.value); };
  es.addEventListener('put', h);
  es.addEventListener('patch', h);
  if (onCancel) es.addEventListener('cancel', onCancel);
  return es;
}

/* Wait until the connection knows all the ways it can be reached (or give up waiting after 3 s). */
const iceDone = pc => new Promise(res => {
  if (pc.iceGatheringState === 'complete') return res();
  const t = setTimeout(res, 3000);
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
});

/* Direct-connection messages: big ones (photos) are sent in pieces and put back together. */
const CHUNK = 16000;
async function channelSend(dc, obj) {
  const s = JSON.stringify(obj), id = randomB64(6), n = Math.ceil(s.length / CHUNK) || 1;
  for (let i = 0; i < n; i++) {
    if (dc.readyState !== 'open') throw new Error('Direct connection closed');
    if (dc.bufferedAmount > 1 << 20) await new Promise(r => { dc.bufferedAmountLowThreshold = 1 << 18; dc.addEventListener('bufferedamountlow', r, { once: true }); });
    dc.send(JSON.stringify({ k: id, i, n, p: s.slice(i * CHUNK, (i + 1) * CHUNK) }));
  }
}
function channelReceiver(onMessage) {
  const parts = new Map();
  return e => {
    let c; try { c = JSON.parse(e.data); } catch { return; }
    if (!c || typeof c.k !== 'string' || !(c.n >= 1)) return;
    const got = parts.get(c.k) || [];
    got[c.i] = c.p;
    if (got.filter(x => x !== undefined).length < c.n) { parts.set(c.k, got); return; }
    parts.delete(c.k);
    try { onMessage(JSON.parse(got.join(''))); } catch (err) { console.error(err); }
  };
}

/* --- Computer side --- */
const pair = { sid: null, keyStr: '', key: null, es: null, phoneAt: 0, lastTarget: '', queue: Promise.resolve(), done: new Set(), timer: 0, rtc: null, dc: null, offerId: '' };
const phoneOnline = () => !!pair.sid && (pair.dc?.readyState === 'open' || Date.now() - pair.phoneAt < 50000);
const isDirect = () => pair.dc?.readyState === 'open';

function resumePair() {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(PAIR_KEY) || 'null'); } catch { /* ignore */ }
  if (saved?.sid && saved?.key) startPair(saved);
}

async function startPair(saved) {
  if (pair.sid) return;
  pair.sid = saved?.sid || newPairId();
  pair.keyStr = saved?.key || randomB64(32);
  try { sessionStorage.setItem(PAIR_KEY, JSON.stringify({ sid: pair.sid, key: pair.keyStr })); } catch { /* ignore */ }
  pair.key = await importPairKey(pair.keyStr);
  pair.lastTarget = '';
  const sid = pair.sid;
  pair.es = listen(pairURL(sid), (path, value) => { if (pair.sid === sid) handlePairUpdate(path, value); },
    () => { stopPair(false); toast('The phone link was refused. Check the Firebase rules.'); });
  pair.timer = setInterval(updatePairUI, 10000);
  pairSendTarget();
  updatePairUI();
}

function closeDirect() {
  try { pair.dc?.close(); } catch { /* ignore */ }
  try { pair.rtc?.close(); } catch { /* ignore */ }
  pair.dc = null; pair.rtc = null;
}

function stopPair(clearRemote = true) {
  if (!pair.sid) return;
  if (clearRemote) pairSend(pair.sid, '', 'DELETE').catch(() => {});
  pair.es?.close();
  closeDirect();
  clearInterval(pair.timer);
  Object.assign(pair, { sid: null, keyStr: '', key: null, es: null, phoneAt: 0, lastTarget: '', offerId: '' });
  pair.done.clear();
  try { sessionStorage.removeItem(PAIR_KEY); } catch { /* ignore */ }
  updatePairUI();
}
// Closing or reloading the page wipes everything for the link from Firebase. A reload sets it up again.
window.addEventListener('pagehide', () => { if (pair.sid) pairSend(pair.sid, '', 'DELETE').catch(() => {}); });

function handlePairUpdate(path, value) {
  const [top, key] = path;
  if (!top) { // the whole link at once (first connect)
    if (value?.phone) seenPhone();
    for (const [k, m] of Object.entries(value?.msgs || {})) relayMessage(k, m);
    if (value?.rtc?.offer) acceptOffer(value.rtc.offer);
  } else if (top === 'phone' && value) seenPhone();
  else if (top === 'msgs') {
    if (!key) for (const [k, m] of Object.entries(value || {})) relayMessage(k, m);
    else if (path.length === 2 && value) relayMessage(key, value);
  } else if (top === 'rtc') {
    if (!key && value?.offer) acceptOffer(value.offer);
    else if (key === 'offer' && path.length === 2 && value) acceptOffer(value);
  }
}

function seenPhone() {
  const first = !phoneOnline();
  pair.phoneAt = Date.now();
  if (first) toast('Phone connected');
  updatePairUI();
}

/* The phone asks for a direct connection; answer it. */
async function acceptOffer(sealed) {
  if (!window.RTCPeerConnection || !sealed?.e) return;
  const sid = pair.sid;
  let offer;
  try { offer = await unseal(pair.key, sealed.e); } catch { return; }
  if (!offer?.id || offer.id === pair.offerId || pair.sid !== sid) return;
  pair.offerId = offer.id;
  closeDirect();
  const rtc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  pair.rtc = rtc;
  rtc.ondatachannel = e => {
    const dc = e.channel;
    pair.dc = dc;
    dc.onopen = () => { seenPhone(); pairSend(sid, '/rtc', 'DELETE').catch(() => {}); updatePairUI(); };
    dc.onclose = () => { if (pair.dc === dc) pair.dc = null; updatePairUI(); };
    dc.onmessage = channelReceiver(m => handlePhoneMessage(m, dc));
  };
  try {
    await rtc.setRemoteDescription(offer.sdp);
    await rtc.setLocalDescription(await rtc.createAnswer());
    await iceDone(rtc);
    if (pair.rtc !== rtc) return;
    await pairSend(sid, '/rtc/answer', 'PUT', { e: await seal(pair.key, { id: offer.id, sdp: rtc.localDescription.toJSON() }), t: SERVER_TIME });
  } catch (e) { console.warn('Direct connection not possible', e); }
}

/* A locked message that came the backup way, through Firebase. */
function relayMessage(fbKey, sealed) {
  const sid = pair.sid, key = pair.key;
  if (!sealed?.e || pair.done.has('fb:' + fbKey)) return;
  pair.done.add('fb:' + fbKey);
  pair.phoneAt = Date.now();
  unseal(key, sealed.e)
    .then(m => handlePhoneMessage(m, null))
    .catch(e => { console.error(e); toast('Something from the phone couldn’t be opened'); })
    .finally(() => pairSend(sid, '/msgs/' + fbKey, 'DELETE').catch(() => {}));
}

/* Photos and numbers from the phone, whichever way they came. Each one is handled once. */
function handlePhoneMessage(m, dc) {
  if (!m || typeof m !== 'object') return;
  pair.phoneAt = Date.now();
  if (m.type === 'hello' || m.type === 'ping') { seenPhone(); return; }
  if (!m.id || pair.done.has(m.id)) { if (dc && m.id) channelSend(dc, { type: 'ack', id: m.id }).catch(() => {}); return; }
  pair.done.add(m.id);
  const job = m.type === 'photo' ? () => savePhonePhoto(m) : m.type === 'field' ? () => savePhoneField(m) : null;
  if (!job) return;
  pair.queue = pair.queue.then(job)
    .then(() => { if (dc && dc.readyState === 'open') return channelSend(dc, { type: 'ack', id: m.id }); })
    .catch(e => { console.error(e); toast('Something from the phone couldn’t be opened'); });
}

/* Tell the phone which return is open here, so it can show the student's name. Locked first. */
function pairSendTarget() {
  if (!pair.sid || !pair.key) return;
  const r = current;
  const meta = r ? { rid: r.id, name: r.studentName || 'New return', ids: [assetId(r), r.serial].filter(Boolean).join(' · '), serial: r.serial || '', asset: r.asset || '', n: r.photos.length } : { rid: null };
  const key = JSON.stringify(meta);
  if (key === pair.lastTarget) return;
  pair.lastTarget = key;
  const sid = pair.sid;
  seal(pair.key, meta)
    .then(e => pairSend(sid, '/meta', 'PUT', { e, t: SERVER_TIME }))
    .catch(e => { console.warn(e); pair.lastTarget = ''; });
}

/* A serial or asset number scanned or typed on the phone. */
async function savePhoneField(m) {
  const field = m.f;
  if (field !== 'serial' && field !== 'asset') return;
  const v = field === 'asset' ? String(m.v ?? '').replace(/\D/g, '').slice(0, 12) : String(m.v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 30);
  const r = current?.id === m.rid ? current : await db.get(m.rid);
  if (!r || r[field] === v) return;
  r[field] = v;
  if (r === current) {
    const input = $(field === 'asset' ? '#f-asset' : '#f-serial');
    if (input) input.value = v;
    await saveNow(); updateTag();
  } else { r.updatedAt = new Date().toISOString(); await db.put(r); if (isDesk()) renderHome(); }
  if (v) toast(`${field === 'asset' ? 'Asset number' : 'Serial number'} from phone: ${field === 'asset' ? 'A000' + v : v}`);
}

const imageSize = blob => new Promise((res, rej) => {
  const u = URL.createObjectURL(blob), i = new Image();
  i.onload = () => { URL.revokeObjectURL(u); res({ w: i.naturalWidth, h: i.naturalHeight }); };
  i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Not an image')); };
  i.src = u;
});

async function savePhonePhoto(m) {
  if (typeof m.data !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(m.data)) throw new Error('Not a photo');
  const blob = await (await fetch(m.data)).blob();
  const { w, h } = await imageSize(blob);
  const photo = { id: uid(), blob, w, h, caption: String(m.caption || '').slice(0, 500) };
  const r = current?.id === m.rid ? current : await db.get(m.rid);
  if (!r) { toast('A photo arrived for a return that isn’t on this computer'); return; }
  r.photos.push(photo);
  if (r === current) { await saveNow(); refreshPhotos(); }
  else { r.updatedAt = new Date().toISOString(); await db.put(r); if (isDesk()) renderHome(); }
  toast(r === current ? 'Photo added from phone' : `Photo added to ${r.studentName || 'another return'}`);
}

/* Swap in just the photos section, so typing elsewhere in the form isn't interrupted. */
function refreshPhotos() {
  const sec = $('#sec-photos');
  if (!sec || !current) return;
  sec.outerHTML = sectionPhotos(current);
  for (const s of steps(current)) $(`[data-step="${s.key}"]`)?.classList.toggle('is-done', s.done);
  updateTag();
}

function pairChip() {
  if (!finePointer()) return '<span></span>';
  const on = phoneOnline();
  return `<button type="button" class="pair-chip${on ? ' live' : ''}" data-act="pair" aria-label="${on ? 'Phone connected. Show phone camera options' : 'Connect a phone to take photos'}">
    ${ICON.phone}<span>${on ? (isDirect() ? 'Phone connected directly' : 'Phone connected') : pair.sid ? 'Waiting for phone' : 'Connect phone'}</span>${on ? '<i class="live-dot" aria-hidden="true"></i>' : ''}</button>`;
}

let pairSheetUpdate = null;
function updatePairUI() {
  const chip = $('.pair-chip');
  if (chip) chip.outerHTML = pairChip();
  const tile = $('#sec-photos [data-act="pair"] span');
  if (tile) tile.textContent = pair.sid ? 'Phone linked' : 'From phone';
  pairSheetUpdate?.();
}

async function openPairSheet() {
  await startPair();
  const link = location.origin + location.pathname + '#/pair/' + pair.sid + '.' + pair.keyStr;
  const d = sheet(`<div class="sheet-body pair-sheet">
    <div class="sheet-head"><span></span><h2>Take Photos with a Phone</h2><button class="link strong" data-done>Done</button></div>
    <div class="pair-grid">
      <div class="qr-box" data-qr role="img" aria-label="QR code that opens the phone camera page"><span class="spin dark" aria-hidden="true"></span></div>
      <ol class="guide-steps">
        <li><span class="step-n">1</span><span>Open the <strong>Camera</strong> app on the phone and point it at this code.</span></li>
        <li><span class="step-n">2</span><span>Tap the link that pops up. A camera page opens on the phone.</span></li>
        <li><span class="step-n">3</span><span>Take photos or scan the serial number. They appear in the return that’s open on this computer.</span></li>
      </ol>
    </div>
    <div class="pair-state" data-state role="status" aria-live="polite"></div>
    <div class="group" style="margin-top:16px">
      <button class="row center" data-copy>${ICON.copy.replace('<svg', '<svg class="inline-icon"')}Copy Link Instead</button>
      <button class="row destructive" data-stop>Disconnect Phone</button>
    </div>
    <p class="group-footer">${ICON.lock.replace('<svg', '<svg class="inline-icon"')} The code holds a secret key that only this computer and your phone know. Photos and numbers go straight to this computer when the network allows. Otherwise they’re locked with the key before they’re sent, so nobody else can read them. The link ends when you close this page or disconnect.</p>
  </div>`, () => { pairSheetUpdate = null; }, 'sheet sheet-wide');
  pairSheetUpdate = () => {
    const st = $('[data-state]', d);
    if (!pair.sid) { d.close(); return; }
    const target = current ? `Photos will go to <strong>${esc(current.studentName || 'this new return')}</strong>.` : 'Open a return to receive photos.';
    st.className = 'pair-state' + (phoneOnline() ? ' ok' : '');
    st.innerHTML = phoneOnline()
      ? `${ICON.check}<span><strong>Phone connected${isDirect() ? ' directly' : ''}.</strong> ${target}</span>`
      : `<span class="spin dark" aria-hidden="true"></span><span>Waiting for the phone… ${target}</span>`;
  };
  pairSheetUpdate();
  $('[data-done]', d).onclick = () => d.close();
  $('[data-copy]', d).onclick = () => copyText(link).then(ok => toast(ok ? 'Link copied. Send it to the phone.' : 'Couldn’t copy'));
  $('[data-stop]', d).onclick = () => { stopPair(); d.close(); toast('Phone disconnected'); };
  try {
    await loadScript('lib/qrcode.js');
    const q = qrcode(0, 'M');
    q.addData(link);
    q.make();
    $('[data-qr]', d).innerHTML = q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
  } catch (e) {
    console.error(e);
    $('[data-qr]', d).innerHTML = '<p class="fine">Couldn’t draw the code. Use Copy Link Instead.</p>';
  }
}

/* --- Phone side: the page the QR code opens --- */
const cam = { es: [], timer: 0, meta: undefined, sid: null, key: null, vals: {}, pending: {}, rtc: null, dc: null, offerId: '', acks: new Map(), tries: 0, retry: 0 };
function stopPhoneCamera() {
  cam.es.forEach(es => es.close());
  clearInterval(cam.timer);
  clearTimeout(cam.retry);
  document.removeEventListener('visibilitychange', camPing);
  Object.values(cam.pending).forEach(clearTimeout);
  try { cam.dc?.close(); cam.rtc?.close(); } catch { /* ignore */ }
  cam.acks.clear();
  Object.assign(cam, { es: [], timer: 0, meta: undefined, sid: null, key: null, vals: {}, pending: {}, rtc: null, dc: null, offerId: '', tries: 0, retry: 0 });
}
function camPing() {
  if (!cam.sid || document.visibilityState !== 'visible') return;
  pairSend(cam.sid, '/phone', 'PUT', { t: SERVER_TIME }).catch(() => {});
  if (cam.dc?.readyState === 'open') channelSend(cam.dc, { type: 'ping' }).catch(() => {});
}
function camLinkState() {
  const el = $('[data-cam-link]');
  if (!el) return;
  const direct = cam.dc?.readyState === 'open';
  el.className = 'cam-link' + (direct ? ' direct' : '');
  el.innerHTML = `${ICON.lock}<span>${direct ? 'Direct, private connection to the computer' : 'Private connection: everything is locked before it’s sent'}</span>`;
}

/* Ask the computer for a direct connection. If it can't be made, the locked backup is used. */
async function startDirect() {
  const sid = cam.sid;
  if (!window.RTCPeerConnection || !sid || cam.tries >= 3) return;
  cam.tries++;
  try { cam.dc?.close(); cam.rtc?.close(); } catch { /* ignore */ }
  const rtc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  const dc = rtc.createDataChannel('returns', { ordered: true });
  cam.rtc = rtc; cam.dc = dc;
  dc.onopen = () => { cam.tries = 0; channelSend(dc, { type: 'hello' }).catch(() => {}); camLinkState(); };
  dc.onclose = () => {
    if (cam.dc !== dc) return;
    cam.dc = null; camLinkState();
    for (const [, a] of cam.acks) a.fail(new Error('Direct connection closed'));
    clearTimeout(cam.retry);
    if (cam.sid === sid) cam.retry = setTimeout(startDirect, 3000);
  };
  dc.onmessage = channelReceiver(m => { if (m?.type === 'ack') cam.acks.get(m.id)?.ok(); });
  try {
    await rtc.setLocalDescription(await rtc.createOffer());
    await iceDone(rtc);
    if (cam.rtc !== rtc) return;
    cam.offerId = randomB64(9);
    await pairSend(sid, '/rtc/offer', 'PUT', { e: await seal(cam.key, { id: cam.offerId, sdp: rtc.localDescription.toJSON() }), t: SERVER_TIME });
  } catch (e) { console.warn('Direct connection not possible', e); }
}
async function onAnswer(sealed) {
  if (!sealed?.e || !cam.rtc || cam.rtc.signalingState !== 'have-local-offer') return;
  try {
    const a = await unseal(cam.key, sealed.e);
    if (a?.id === cam.offerId) await cam.rtc.setRemoteDescription(a.sdp);
  } catch (e) { console.warn(e); }
}

/* Send one photo or number: directly if connected (and the computer confirms it), otherwise locked via Firebase. */
async function phoneSend(msg) {
  msg.id = randomB64(12);
  const dc = cam.dc;
  if (dc?.readyState === 'open') {
    try {
      await new Promise((ok, fail) => {
        const t = setTimeout(() => fail(new Error('No reply')), 20000);
        cam.acks.set(msg.id, { ok: () => { clearTimeout(t); ok(); }, fail: e => { clearTimeout(t); fail(e); } });
        channelSend(dc, msg).catch(e => { clearTimeout(t); fail(e); });
      });
      return 'direct';
    } catch (e) { console.warn('Direct send failed, using backup', e); }
    finally { cam.acks.delete(msg.id); }
  }
  await pairSend(cam.sid, '/msgs', 'POST', { e: await seal(cam.key, msg), t: SERVER_TIME });
  return 'relay';
}

async function renderPhoneCamera(sid, keyStr) {
  stopPhoneCamera();
  revokeAll();
  cam.sid = sid;
  document.title = 'Phone Camera · Laptop Returns';
  app.innerHTML = `
    <header class="nav bordered"><div class="nav-inner">
      <a class="back" href="#/">${ICON.back}<span>Returns</span></a>
      <span class="nav-title">Phone Camera</span><span></span></div></header>
    <main class="page cam-page">
      <section class="tag-card" aria-live="polite">
        <div class="cam-label">Sending to the computer</div>
        <div class="tag-name" data-cam-name>Connecting…</div>
        <div class="tag-ids" data-cam-ids></div>
        <div class="cam-link" data-cam-link></div>
      </section>
      <div class="cam-actions">
        <label class="btn btn-prominent btn-block cam-btn" data-cam-btn>${ICON.camera}Take Photo<input type="file" accept="image/*" capture="environment" data-cam-input class="vh" disabled></label>
        <label class="btn btn-gray btn-block cam-btn" data-cam-btn>${ICON.photo}Choose from Library<input type="file" accept="image/*" multiple data-cam-input class="vh" disabled></label>
      </div>
      <h2 class="group-header">Scan numbers</h2>
      <div class="group" data-cam-fields>
        <div class="row field"><label class="row-label" for="f-serial">Serial no.</label>
          <input id="f-serial" data-remote="serial" placeholder="C02XXXXXXXXX" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" class="mono" enterkeyhint="done" disabled>
          <button type="button" class="scan-btn" data-act="scan" data-mode="serial" aria-label="Scan serial number with the camera" disabled>${ICON.scan}</button></div>
        <div class="row field"><label class="row-label" for="f-asset">Asset no.</label><span class="prefix" aria-hidden="true">A000</span>
          <input id="f-asset" data-remote="asset" inputmode="numeric" pattern="[0-9]*" placeholder="1234" autocomplete="off" class="mono" enterkeyhint="done" disabled>
          <button type="button" class="scan-btn" data-act="scan" data-mode="asset" aria-label="Scan asset label with the camera" disabled>${ICON.scan}</button></div>
      </div>
      <p class="group-footer" data-cam-sent>Tap ${ICON.scan.replace('<svg', '<svg class="inline-icon"')} to scan. Numbers go straight into the return on the computer.</p>
      <p class="group-footer" data-cam-note>Keep this page open. Photos and numbers go to whichever return is open on the computer.</p>
      <section data-sent-wrap hidden><h2 class="group-header">Sent</h2><div class="group"><div class="photo-grid" data-sent></div></div></section>
    </main>`;
  if (!keyStr) {
    $('[data-cam-name]').textContent = 'Old link';
    $('[data-cam-ids]').textContent = 'This link is from an older version. Scan the code on the computer again.';
    return;
  }
  try { cam.key = await importPairKey(keyStr); } catch {
    $('[data-cam-name]').textContent = 'Can’t open this link';
    $('[data-cam-ids]').textContent = 'This browser can’t do private connections. Try Safari or Chrome, and make sure the link starts with https.';
    return;
  }
  if (cam.sid !== sid) return;
  camLinkState();
  const setMeta = meta => {
    cam.meta = meta;
    const ready = !!meta?.rid;
    $$('[data-cam-input], [data-cam-fields] input, [data-cam-fields] button').forEach(i => { i.disabled = !ready; });
    // Show the return's current numbers, unless they're being typed on the phone right now.
    for (const f of ['serial', 'asset']) {
      const input = $(`[data-remote="${f}"]`);
      if (input && document.activeElement !== input && !cam.pending[f]) { input.value = ready ? meta[f] || '' : ''; cam.vals[f] = input.value; }
    }
    $$('[data-cam-btn]').forEach(b => b.classList.toggle('is-disabled', !ready));
    $('[data-cam-name]').textContent = meta === null ? 'Not connected' : ready ? meta.name : 'No return open';
    $('[data-cam-ids]').textContent = meta === null ? 'The computer page was closed or disconnected. Scan its code again.' : ready ? meta.ids || '' : 'Open a return on the computer to send photos to it.';
  };
  let first = true;
  cam.es.push(listen(pairURL(sid, '/meta'), async (path, value) => {
    if (path.length) return; // the computer always replaces the whole (locked) summary
    if (!value) { setMeta(null); return; }
    try { setMeta(await unseal(cam.key, value.e)); } catch { setMeta(null); return; }
    if (first || !cam.dc) { first = false; cam.tries = 0; startDirect(); } // (re)connect when the computer (re)appears
  }, () => setMeta(null)));
  cam.es.push(listen(pairURL(sid, '/rtc/answer'), (path, value) => { if (!path.length && value) onAnswer(value); }));
  cam.es[0].onerror = () => { if (cam.meta === undefined) $('[data-cam-ids]').textContent = 'Can’t reach the computer yet. Check the phone has internet.'; };
  camPing();
  cam.timer = setInterval(camPing, 20000);
  document.addEventListener('visibilitychange', camPing);
}

/* Numbers typed or scanned on the phone: cleaned up the same way as on the form, then sent. */
function remoteFieldInput(t) {
  const f = t.dataset.remote, prev = cam.vals[f] ?? '';
  const bulk = t.value.length - prev.length > 1;
  const v = f === 'asset'
    ? (bulk ? cleanAsset(t.value) : t.value.replace(/^A0*/i, '').replace(/\D/g, ''))
    : (bulk ? cleanSerial(t.value) : t.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
  if (bulk && !v) toast(`No ${f === 'asset' ? 'A000' : 'serial'} number found in that. Try again or type it.`);
  if (v !== t.value) t.value = v;
  remoteFieldSet(f, v, false);
}
function remoteFieldSet(f, v, now) {
  const input = $(`[data-remote="${f}"]`);
  if (input) input.value = v;
  cam.vals[f] = v;
  clearTimeout(cam.pending[f]);
  const send = async () => {
    cam.pending[f] = 0;
    const rid = cam.meta?.rid, note = $('[data-cam-sent]');
    if (!cam.sid || !rid) return;
    try {
      await phoneSend({ type: 'field', f, v, rid });
      if (note) note.innerHTML = `${ICON.check.replace('<svg', '<svg class="inline-icon sent-tick"')} ${f === 'asset' ? 'Asset number' : 'Serial number'} sent to the computer.`;
      if (now) toast(`${f === 'asset' ? 'Asset number' : 'Serial number'} sent to the computer`);
    } catch (e) {
      console.error(e);
      toast('Couldn’t send. Check the phone’s internet and try again.');
    }
  };
  if (now) send(); else cam.pending[f] = setTimeout(send, 1200);
}

async function sendFromPhone(files) {
  const rid = cam.meta?.rid;
  if (!cam.sid || !rid || !files.length) return;
  $('[data-sent-wrap]').hidden = false;
  for (const f of files) {
    const el = document.createElement('div');
    el.className = 'thumb sending';
    el.innerHTML = '<span class="thumb-state"><span class="spin" aria-hidden="true"></span></span>';
    $('[data-sent]').prepend(el);
    try {
      const { blob } = await compressImage(f, 1600, 0.8);
      el.insertAdjacentHTML('afterbegin', `<img src="${objURL(blob)}" alt="">`);
      await phoneSend({ type: 'photo', data: await blobToDataURL(blob), rid, caption: '' });
      el.className = 'thumb sent';
      el.querySelector('.thumb-state').innerHTML = ICON.check;
    } catch (e) {
      console.error(e);
      el.className = 'thumb failed';
      el.querySelector('.thumb-state').innerHTML = ICON.alert;
      toast('Couldn’t send that photo. Check the phone’s internet and try again.');
    }
  }
}
app.addEventListener('change', e => {
  if (!e.target.matches('[data-cam-input]')) return;
  const files = [...e.target.files];
  e.target.value = '';
  sendFromPhone(files);
});

/* Pen tablet signing. A screenless tablet like an XP-Pen covers the whole screen, so a small box is
   hard to hit. Here the page goes full screen and the whole screen (so the whole tablet) becomes the
   signing area: every pen stroke, wherever it lands, is drawn shrunk into the box in the middle.
   The box has the same shape as the screen, so the signature isn't stretched. */
function openPenSignature() {
  const r = current;
  const d = sheet(`<div class="pen-full">
    <div class="pen-bar">
      <button class="pen-btn" data-cancel>Cancel</button>
      <div class="pen-status" data-pen-status role="status">${ICON.tablet}<span><strong>Waiting for the pen.</strong> Sign anywhere on the tablet. It all goes into the box.</span></div>
      <button class="pen-btn" data-clear>Clear</button>
      <button class="pen-btn strong" data-save>Done</button>
    </div>
    <div class="pen-stage">
      <p class="agreement">${AGREEMENT}</p>
      <div class="pen-box"><canvas role="img" aria-label="Signature box. Sign anywhere on the pen tablet."></canvas>
        <span class="sig-line">Sign above the line</span><i class="pen-dot" hidden></i></div>
    </div>
  </div>`, null, 'pen-sheet');
  const c = $('canvas', d), ctx = c.getContext('2d'), box = $('.pen-box', d), dot = $('.pen-dot', d);
  // Strokes are kept as fractions of the box (-0.5 to 0.5), so they redraw correctly at any size.
  let drawing = false, strokes = [], padW = 0, padH = 0, sawPen = false, sawMouse = false;
  const fit = () => box.style.setProperty('--ar', String(window.innerWidth / Math.max(1, window.innerHeight)));
  const line = (a, b) => {
    ctx.lineWidth = (a.w + b.w) / 2;
    ctx.beginPath();
    ctx.moveTo((a.x + 0.5) * padW, (a.y + 0.5) * padH);
    ctx.lineTo((b.x + 0.5) * padW, (b.y + 0.5) * padH);
    ctx.stroke();
  };
  const paint = () => {
    const rect = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (!rect.width || !rect.height) return;
    padW = rect.width; padH = rect.height;
    c.width = Math.round(rect.width * dpr); c.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, padW, padH);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
    for (const st of strokes) {
      if (st.length === 1) line(st[0], { ...st[0], x: st[0].x + 0.0005 });
      for (let i = 1; i < st.length; i++) line(st[i - 1], st[i]);
    }
  };
  const relayout = () => { fit(); requestAnimationFrame(paint); };
  // The whole window maps onto the box.
  const pt = e => ({ x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5, w: penWidth(e) });
  const status = $('[data-pen-status]', d);
  const setStatus = () => {
    if (sawPen) { status.className = 'pen-status ok'; status.lastElementChild.innerHTML = '<strong>Pen connected.</strong> Sign anywhere on the tablet. Press harder for a thicker line.'; }
    else if (sawMouse) { status.className = 'pen-status warn'; status.lastElementChild.innerHTML = '<strong>Drawing like a mouse.</strong> If pressing harder doesn’t thicken the line, turn on <strong>Windows Ink</strong> in the XP-Pen app.'; }
  };
  const showDot = e => {
    const q = pt(e);
    dot.hidden = false;
    dot.style.transform = `translate(${(q.x + 0.5) * padW}px, ${(q.y + 0.5) * padH}px)`;
  };
  const onDown = e => {
    if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.pointerType === 'pen') sawPen = true; else if (e.pointerType === 'mouse') sawMouse = true;
    setStatus();
    drawing = true; e.preventDefault();
    strokes.push([pt(e)]);
    line(strokes[strokes.length - 1][0], { ...strokes[strokes.length - 1][0], x: strokes[strokes.length - 1][0].x + 0.0005 });
    try { d.setPointerCapture(e.pointerId); } catch { /* keep drawing even if capture isn't allowed */ }
  };
  const onMove = e => {
    if (e.pointerType === 'pen') { if (!sawPen) { sawPen = true; setStatus(); } showDot(e); }
    if (!drawing) return;
    const st = strokes[strokes.length - 1], evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      const q = pt(ev), prev = st[st.length - 1];
      q.w = prev.w * 0.6 + q.w * 0.4; // smooth sudden pressure jumps
      st.push(q); line(prev, q);
    }
  };
  const onUp = () => { drawing = false; };
  d.addEventListener('pointerdown', onDown);
  d.addEventListener('pointermove', onMove);
  d.addEventListener('pointerup', onUp);
  d.addEventListener('pointercancel', onUp);
  d.addEventListener('pointerleave', () => { dot.hidden = true; });
  // Full screen makes the browser window the same size as the screen the tablet is mapped to.
  let wentFull = false;
  const root = document.documentElement;
  if (root.requestFullscreen && !document.fullscreenElement) {
    root.requestFullscreen({ navigationUI: 'hide' }).then(() => { wentFull = true; }).catch(() => {});
  }
  const ro = new ResizeObserver(() => requestAnimationFrame(paint));
  ro.observe(c);
  window.addEventListener('resize', relayout);
  d.addEventListener('close', () => {
    ro.disconnect();
    window.removeEventListener('resize', relayout);
    if (wentFull && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  });
  relayout();
  $('[data-clear]', d).onclick = () => { strokes = []; paint(); };
  $('[data-cancel]', d).onclick = () => d.close();
  $('[data-save]', d).onclick = async () => {
    if (strokes.length) {
      r.signature = cropSignature(c);
      r.signedAt = new Date().toISOString();
      if (current === r) { await saveNow(); renderReport(); }
      toast('Signature saved');
    }
    d.close();
  };
}

/* Trim the empty space around a signature, so it fills the line on the PDF. */
function cropSignature(c) {
  const x = c.getContext('2d'), { width: W, height: H } = c;
  const px = x.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
    const k = (y * W + i) * 4;
    if (px[k] < 200) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return c.toDataURL('image/png');
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.06) + 8;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  const o = out.getContext('2d');
  o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height);
  o.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

/* ---------- Text reading (OCR). Downloads once, then works offline. ---------- */
const scripts = {};
function loadScript(src) {
  return scripts[src] ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.crossOrigin = 'anonymous'; s.onload = res;
    s.onerror = () => { delete scripts[src]; s.remove(); rej(new Error('Could not load ' + src)); };
    document.head.append(s);
  });
}

/* PaddleOCR text recognition, run in a background worker (ocr-worker.js) so the camera
   preview never freezes while a frame is being read. Two models work together:
   - fast: PP-OCRv5 English (about 8 MB), reads every steady frame so the scanner feels live;
   - big:  PP-OCRv5 server (about 85 MB), Paddle's most accurate reader, double-checks the key line.
   Both download the first time the scanner opens and are cached for offline use after that. */
const HF_MODELS = 'https://huggingface.co/monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/';
const OCR_MODELS = {
  fast: { model: HF_MODELS + 'english/rec.onnx', dict: HF_MODELS + 'english/dict.txt', size: 8e6 },
  big: { model: HF_MODELS + 'chinese/rec.onnx', dict: HF_MODELS + 'chinese/dict.txt', size: 85e6 },
  // Finds where the lines of text are, ignoring barcodes and graphics (about 5 MB).
  det: { model: 'https://cdn.jsdelivr.net/npm/@gutenye/ocr-models@1.4.2/assets/ch_PP-OCRv4_det_infer.onnx', dict: null, size: 4.7e6 },
};
const ocrModels = {}, ocrLoading = {};
let paddle = null; // set once the fast model is ready

let ocrWorker = null, ocrSeq = 0;
const ocrCalls = new Map();
function worker() {
  if (ocrWorker) return ocrWorker;
  ocrWorker = new Worker('ocr-worker.js');
  ocrWorker.onmessage = e => {
    const m = e.data, call = ocrCalls.get(m.id);
    if (!call) return;
    if (m.progress !== undefined) { call.onProgress?.(m.progress); return; }
    ocrCalls.delete(m.id);
    m.error ? call.reject(new Error(m.error)) : call.resolve(m);
  };
  ocrWorker.onerror = e => {
    console.error('Text reader worker failed', e.message);
    for (const c of ocrCalls.values()) c.reject(new Error('Text reader stopped'));
    ocrCalls.clear(); ocrWorker = null;
  };
  return ocrWorker;
}
function callWorker(msg, onProgress, transfer = []) {
  return new Promise((resolve, reject) => {
    const id = ++ocrSeq;
    ocrCalls.set(id, { resolve, reject, onProgress });
    worker().postMessage({ ...msg, id }, transfer);
  });
}

function getModel(which, onProgress) {
  if (ocrModels[which]) return Promise.resolve(ocrModels[which]);
  return ocrLoading[which] ||= callWorker({ type: 'load', which, ...OCR_MODELS[which] }, onProgress)
    .then(() => (ocrModels[which] = { which }))
    .catch(e => { ocrLoading[which] = null; throw e; });
}
async function getPaddle(onProgress) {
  let a = 0, b = 0;
  const report = () => onProgress?.((a * 8 + b * 4.7) / 12.7);
  await Promise.all([getModel('fast', p => { a = p; report(); }), getModel('det', p => { b = p; report(); })]);
  paddle = ocrModels.fast;
  return paddle;
}

/* Find the lines of text in a crop with the detection model. Returns rectangles as fractions
   of the crop, top to bottom, or null if the model isn't available. */
async function detectLines(raw) {
  if (!ocrModels.det) return null;
  const scale = Math.min(1, 960 / raw.width);
  const W = Math.max(32, Math.ceil(raw.width * scale / 32) * 32), H = Math.max(32, Math.ceil(raw.height * scale / 32) * 32);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(shrinkTo(raw, H), 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, n = W * H, f = new Float32Array(3 * n);
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  for (let i = 0; i < n; i++) for (let ch = 0; ch < 3; ch++) f[ch * n + i] = (d[i * 4 + ch] / 255 - mean[ch]) / std[ch];
  const { map, W: mw, H: mh } = await callWorker({ type: 'det', data: f, W, H }, null, [f.buffer]);
  // Group neighbouring "text" pixels into boxes.
  const seen = new Uint8Array(mw * mh), boxes = [], stack = [];
  for (let i = 0; i < mw * mh; i++) {
    if (seen[i] || map[i] < 0.3) continue;
    let x0 = mw, y0 = mh, x1 = 0, y1 = 0, area = 0, sum = 0;
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(), jx = j % mw, jy = (j / mw) | 0;
      area++; sum += map[j];
      if (jx < x0) x0 = jx; if (jx > x1) x1 = jx; if (jy < y0) y0 = jy; if (jy > y1) y1 = jy;
      for (const k of [j - 1, j + 1, j - mw, j + mw]) {
        if (k < 0 || k >= mw * mh || seen[k] || map[k] < 0.3) continue;
        if ((k === j - 1 && jx === 0) || (k === j + 1 && jx === mw - 1)) continue;
        seen[k] = 1; stack.push(k);
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (area < 12 || bh < 3 || sum / area < 0.5) continue;
    // Grow the box like PaddleOCR's own "unclip" step, then leave a margin round the text:
    // the reader does much better with some space around the letters.
    const grow = (bw * bh * 1.5) / (2 * (bw + bh));
    const padY = grow + 0.15 * bh, padX = grow + 0.3 * bh;
    boxes.push({
      x: Math.max(0, (x0 - padX) / mw), y: Math.max(0, (y0 - padY) / mh),
      x2: Math.min(1, (x1 + 1 + padX) / mw), y2: Math.min(1, (y1 + 1 + padY) / mh),
    });
  }
  return boxes.sort((p, q) => p.y - q.y).slice(0, 6).map(b => ({ x: b.x, y: b.y, w: b.x2 - b.x, h: b.y2 - b.y }));
}

/* Shrink in halving steps. One big jump turns fine textures (a screen's pixel grid, brushed
   aluminium) into interference patterns over the letters; halving averages them away. */
function shrinkTo(src, targetH) {
  let cur = src;
  while (cur.height / 2 >= targetH) {
    const n = document.createElement('canvas');
    n.width = Math.max(1, Math.round(cur.width / 2)); n.height = Math.max(1, Math.round(cur.height / 2));
    const x = n.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, n.width, n.height);
    cur = n;
  }
  return cur;
}
function copyCanvas(c) { const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; n.getContext('2d').drawImage(c, 0, 0); return n; }

/* Read one line of text from a canvas (the raw camera crop, not contrast-boosted). */
async function readLine(canvas, which = 'fast', withPositions = false) {
  await getModel(which);
  const src = shrinkTo(canvas, 48);
  const H = 48, W = Math.min(960, Math.max(16, Math.round(src.width * H / src.height)));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, W, H);
  enhance(c); // contrast boost after shrinking, so it doesn't amplify texture
  const d = x.getImageData(0, 0, W, H).data, n = W * H, f = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { f[i] = d[i * 4] / 127.5 - 1; f[n + i] = d[i * 4 + 1] / 127.5 - 1; f[2 * n + i] = d[i * 4 + 2] / 127.5 - 1; }
  const r = await callWorker({ type: 'run', which, data: f, W, H }, null, [f.buffer]);
  return withPositions ? { text: r.text, pos: r.pos } : r.text;
}

/* Find the separate text lines in a crop (the recogniser reads one line at a time),
   using the amount of "ink" in each pixel row. Returns rectangles as fractions of the crop. */
function findLines(c) {
  const w = c.width, h = c.height;
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const g = new Uint8Array(w * h), hist = new Uint32Array(256);
  for (let i = 0; i < w * h; i++) { g[i] = d[i * 4]; hist[g[i]]++; }
  let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sB = 0, wB = 0, bestVar = 0, th = 128;
  for (let t = 0; t < 256; t++) { // Otsu threshold
    wB += hist[t]; if (!wB) continue;
    const wF = w * h - wB; if (!wF) break;
    sB += t * hist[t];
    const v = wB * wF * ((sB / wB) - ((sum - sB) / wF)) ** 2;
    if (v > bestVar) { bestVar = v; th = t; }
  }
  let dark = 0; for (let i = 0; i < g.length; i++) if (g[i] <= th) dark++;
  const inkIsDark = dark < g.length / 2; // text is the minority colour
  const ink = i => (inkIsDark ? g[i] <= th : g[i] > th);
  const rows = new Float32Array(h);
  for (let y = 0; y < h; y++) { let n = 0; for (let xx = 0; xx < w; xx++) if (ink(y * w + xx)) n++; rows[y] = n / w; }
  const bands = [];
  let start = -1;
  for (let y = 0; y <= h; y++) {
    const on = y < h && rows[y] > 0.015;
    if (on && start < 0) start = y;
    if (!on && start >= 0) {
      const last = bands[bands.length - 1];
      if (last && start - last.y1 <= Math.max(2, h * 0.02)) last.y1 = y; else bands.push({ y0: start, y1: y });
      start = -1;
    }
  }
  return bands.filter(b => b.y1 - b.y0 >= Math.max(4, h * 0.08)).slice(0, 4).map(b => {
    const bh = b.y1 - b.y0, pad = Math.round(bh * 0.35);
    const y0 = Math.max(0, b.y0 - pad), y1 = Math.min(h, b.y1 + pad);
    let x0 = w, x1 = 0;
    for (let y = b.y0; y < b.y1; y++) for (let xx = 0; xx < w; xx++) if (ink(y * w + xx)) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; }
    x0 = Math.max(0, x0 - bh); x1 = Math.min(w, x1 + bh);
    if (x1 <= x0) { x0 = 0; x1 = w; }
    return { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h };
  });
}

async function readLines(raw, which = 'fast') {
  // Find the lines with the detection model (or, if it isn't loaded, a simpler method),
  // then read each line from the raw crop.
  let lines = null;
  try { lines = await detectLines(raw); } catch (e) { console.warn('Line detection failed', e); }
  if (!lines || !lines.length) lines = findLines(enhance(copyCanvas(shrinkTo(raw, 120))));
  const out = [];
  for (const L of lines) {
    const lc = document.createElement('canvas');
    lc.width = Math.max(1, Math.round(L.w * raw.width)); lc.height = Math.max(1, Math.round(L.h * raw.height));
    lc.getContext('2d').drawImage(raw, L.x * raw.width, L.y * raw.height, lc.width, lc.height, 0, 0, lc.width, lc.height);
    const r = await readLine(lc, which, true);
    out.push({ text: r.text, pos: r.pos.map(p => L.x + p * L.w), canvas: lc, L });
  }
  // If line finding found nothing useful, read the whole crop as one line.
  if (!out.some(l => /\d/.test(l.text))) { const r = await readLine(raw, which, true); out.push({ ...r, canvas: raw, L: { x: 0, w: 1 } }); }
  return out;
}
async function readText(raw, which = 'fast') { return (await readLines(raw, which)).map(l => l.text).join('\n'); }

/* Candidates from lines, minus any that sit against an edge of the box, where part of the
   number is probably outside it (e.g. "C02WXGWXGW" with the last X cut off). */
function safeCandidates(mode, lines) {
  const ok = [], cut = [], EDGE = 0.04;
  for (const l of lines) {
    // Same normalising as the clean-up, keeping each character's position.
    const chars = [], pos = [];
    [...l.text].forEach((ch, i) => { if (/[A-Za-z0-9]/.test(ch)) { chars.push(ch.toUpperCase().replace('O', '0').replace('I', '1')); pos.push(l.pos?.[i] ?? 0.5); } });
    const flat = chars.join('');
    for (const v of candidatesFor(mode, l.text)) {
      const at = flat.lastIndexOf(v);
      const first = at >= 0 ? pos[at] : 0.5, last = at >= 0 ? pos[at + v.length - 1] : 0.5;
      (first < EDGE || last > 1 - EDGE ? cut : ok).push(v);
    }
  }
  return { list: [...new Set(ok)], cutOff: cut.length > 0 && ok.length === 0 };
}

/* ---------- Smart clean-up: keep only the serial / asset number ----------
   Apple serials are 10 or 12 capital letters and digits, and never contain O or I.
   Anything with lowercase letters is a word ("Serial", "No.", or a fragment like "iral"). */
function serialCandidates(text) {
  const found = [];
  // Labels also carry the model number ("Model A2338") and an EMC code ("EMC 3578"). Glued
  // together they can look like a serial, so take them out first.
  const t = String(text)
    .replace(/model\s*(no\.?|number)?\s*:?\s*A\s?\d{4}/gi, ' ')
    .replace(/EMC\s*:?\s*\d{3,4}/gi, ' ')
    .replace(/\bA\d{4}\b/g, ' ');
  // Words like "Serial", "No" or a fragment like "iral" are dropped from the front of a piece.
  // A lowercase letter inside an otherwise capital serial is just a misread capital.
  const pieces = t.split(/[^A-Za-z0-9]+/).filter(Boolean).map(tok => {
    let prev;
    do { prev = tok; tok = tok.replace(/^[A-Z]?[a-z]+(?=[A-Za-z0-9])/, ''); } while (tok !== prev && /[a-z]/.test(tok.slice(0, 2)));
    if (/^[A-Z]?[a-z]+$/.test(tok)) return ''; // the whole piece is a word
    return tok.toUpperCase().replace(/^(SERIALNUMBER|SERIALNO|SERIAL|SN|NO)(?=[A-Z0-9]{10,12}$)/, '');
  });
  const consider = tok => {
    tok = tok.replace(/O/g, '0').replace(/I/g, '1');
    if (tok.length < 10 || tok.length > 12 || !/\d/.test(tok)) return; // Apple serials are 10-12 characters
    if (!found.includes(tok)) found.push(tok);
  };
  pieces.forEach(consider);
  // The reader sometimes puts a space inside a serial ("C02WXG WXGWX"): try neighbours joined.
  for (let i = 0; i + 1 < pieces.length; i++) {
    // Only when neither piece is a whole serial by itself (so "S/N" + serial isn't glued on).
    if (pieces[i] && pieces[i + 1] && pieces[i].length < 10 && pieces[i + 1].length < 10 && /\d/.test(pieces[i] + pieces[i + 1])) consider(pieces[i] + pieces[i + 1]);
  }
  const score = s => (s.length === 12 || s.length === 10 ? 4 : 0) + (/[A-Z]/.test(s) ? 2 : 0) + (/^[A-Z]/.test(s) ? 1 : 0);
  return found.sort((a, b) => score(b) - score(a)).slice(0, 4);
}
function assetCandidates(text) {
  const out = [];
  const s = String(text).toUpperCase().replace(/A[\s0O]{3,}/g, m => m.replace(/O/g, '0')); // OCR often reads 0 as O
  for (const m of s.matchAll(/A\s*0\s*0\s*0\s*(\d(?:\s?\d){0,7})/g)) {
    const v = m[1].replace(/\s/g, '');
    if (!out.includes(v)) out.push(v);
  }
  return out.slice(0, 4);
}
/* For text pasted or inserted all at once (Scan Text, AutoFill, paste). */
function cleanSerial(raw) {
  const c = serialCandidates(raw);
  return c.length ? c[0] : ''; // no proper serial in it: insert nothing rather than junk
}
function cleanAsset(raw) {
  const c = assetCandidates(raw);
  if (c.length) return c[0];
  const digits = String(raw).match(/\d{2,}/g);
  return digits ? digits.sort((a, b) => b.length - a.length)[0].replace(/^0+(?=\d{3})/, '') : '';
}
const candidatesFor = (mode, text) => (mode === 'asset' ? assetCandidates(text) : serialCandidates(text));
const displayFor = (mode, v) => (mode === 'asset' ? 'A000' + v : v);

function applyScan(r, mode, v) {
  if (!r && cam.sid) { remoteFieldSet(mode === 'asset' ? 'asset' : 'serial', v, true); return; } // phone linked to a computer
  const field = mode === 'asset' ? 'asset' : 'serial';
  r[field] = v;
  if (current === r) {
    const f = $(mode === 'asset' ? '#f-asset' : '#f-serial');
    if (f) f.value = v;
    updateTag();
    saveNow();
  }
  toast(`${mode === 'asset' ? 'Asset number' : 'Serial number'} added. Check it matches the label.`);
}

/* Contrast boost: greyscale, then stretch the darkest 2% to black and the lightest 2% to white.
   Helps with the faint grey serial printed on aluminium. */
function enhance(c) {
  const x = c.getContext('2d', { willReadFrequently: true });
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data, hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) { const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; d[i] = g; hist[g]++; }
  const n = d.length / 4;
  let lo = 0, hi = 255, acc = 0;
  for (; lo < 255; lo++) { acc += hist[lo]; if (acc > n * 0.02) break; }
  acc = 0;
  for (; hi > 0; hi--) { acc += hist[hi]; if (acc > n * 0.02) break; }
  const k = 255 / Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, (d[i] - lo) * k)); d[i] = d[i + 1] = d[i + 2] = v; }
  x.putImageData(im, 0, 0);
  return c;
}

/* ---------- iPhone: Apple's built-in Scan Text (Live Text) ----------
   A web page can't open Scan Text itself, but it appears when you tap an empty, focused text field.
   So the scan button focuses the field and shows what to tap next. Apple's reader is far more
   accurate on tiny engraved serials than anything that runs inside a web page. */
const SCREEN_TIP = 'Laptop turns on? The serial is also in <strong>System Settings → General → About</strong>. Big, sharp text on screen is much easier to scan than the engraving.';

function focusForScan(mode) {
  const f = $(mode === 'asset' ? '#f-asset' : '#f-serial');
  if (!f) return;
  f.focus(); // no select(): with text selected iOS shows Cut/Copy instead of AutoFill
  showCoach(mode);
}

function showCoach(mode) {
  hideCoach();
  const row = $(mode === 'asset' ? '#f-asset' : '#f-serial')?.closest('.row');
  if (!row) return;
  const what = mode === 'asset' ? 'asset label' : 'serial number';
  const c = document.createElement('div');
  c.className = 'coach';
  c.setAttribute('role', 'status');
  c.innerHTML = `<div class="coach-text">Tap the box again, then <strong>AutoFill → Scan Text</strong>. Point at the ${what} and tap <strong>Insert</strong>.
      ${mode === 'serial' ? `<span class="coach-tip">${SCREEN_TIP}</span>` : ''}
      <button type="button" class="coach-link" data-act="app-scanner" data-mode="${mode}">Use the app’s scanner instead</button></div>
    <button type="button" class="icon-btn" data-act="hide-coach" aria-label="Hide">${ICON.close}</button>`;
  row.after(c);
  const field = $('input', row);
  field.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== field && !c.matches(':hover')) hideCoach(); }, 300), { once: true });
}
function hideCoach() { $$('.coach').forEach(c => c.remove()); }

function startLiveText(mode) {
  let seenGuide = false;
  try { seenGuide = localStorage.getItem('laptop-returns.livetext') === '1'; } catch { /* ignore */ }
  if (seenGuide) { focusForScan(mode); return; }
  const what = mode === 'asset' ? 'asset label' : 'serial number';
  const d = sheet(`<div class="sheet-body">
    <div class="sheet-head"><button class="link" data-cancel>Cancel</button><h2>Scan with iPhone</h2><span></span></div>
    <p class="guide-intro">Your iPhone’s own text scanner is the most accurate way to read small serial numbers. It works offline.</p>
    <ol class="guide-steps">
      <li><span class="step-n">1</span><span>Tap <strong>Start</strong>, then tap the box again.</span></li>
      <li><span class="step-n">2</span><span>In the menu that pops up, tap <strong>AutoFill</strong>, then <strong>Scan Text</strong> ${ICON.scan.replace('<svg', '<svg class="inline-icon"')}. On older iPhones, Scan Text is right in the first menu.</span></li>
      <li><span class="step-n">3</span><span>Point at the ${what}. When it’s highlighted, tap <strong>Insert</strong>.</span></li>
    </ol>
    ${mode === 'serial' ? `<div class="guide-tip">${ICON.laptop}<p>${SCREEN_TIP}</p></div>` : ''}
    <div class="sheet-actions" style="margin-top:18px">
      <button class="btn btn-prominent btn-block" data-start>Start</button>
      <button class="btn btn-gray btn-block" data-app>Use the App’s Scanner</button>
    </div>
  </div>`);
  $('[data-cancel]', d).onclick = () => d.close();
  $('[data-start]', d).onclick = () => {
    try { localStorage.setItem('laptop-returns.livetext', '1'); } catch { /* ignore */ }
    d.close();
    focusForScan(mode); // must run inside the tap so iOS opens the keyboard
  };
  $('[data-app]', d).onclick = () => { d.close(); openScanner(mode); };
}

/* Combine several live reads so one blurry frame's mistake gets outvoted.
   Reads of the most common length are merged character by character; a result needs
   at least 3 agreeing reads, and an answer already on screen is only replaced when
   another one clearly beats it, so the suggestion doesn't jump around. */
function consensus(reads, current) {
  const byLen = new Map();
  for (const r of reads) byLen.set(r.length, [...(byLen.get(r.length) || []), r]);
  const group = [...byLen.values()].sort((a, b) => b.length - a.length)[0];
  if (!group || group.length < 2) return current || null;
  let out = '';
  for (let i = 0; i < group[0].length; i++) {
    const tally = {};
    for (const r of group) tally[r[i]] = (tally[r[i]] || 0) + 1;
    out += Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0];
  }
  if (!current || current === out) return out;
  const support = v => reads.filter(r => r === v).length;
  return support(out) >= support(current) + 2 ? out : current;
}

/* ---------- Live camera scanner ---------- */
/* Open the main back camera only. On iPhones with several lenses (e.g. 16 Pro), the default
   camera is a "virtual" one that hops between the main and ultra-wide (macro) lenses as you
   move closer, which makes the picture jump. Locking to "Back Camera" keeps it steady. */
async function openBackCamera() {
  const size = { width: { ideal: 3840 }, height: { ideal: 2160 } };
  let s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...size } });
  try {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    const main = cams.find(d => /^back camera$/i.test(d.label.trim()))
      || cams.find(d => /back|rear|environment/i.test(d.label) && !/ultra|tele|dual|triple|wide angle/i.test(d.label));
    const cur = s.getVideoTracks()[0];
    if (main && cur.getSettings().deviceId !== main.deviceId) {
      cur.stop(); // iPhones only allow one camera open at a time
      try { s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: main.deviceId }, ...size } }); }
      catch { s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...size } }); }
    }
  } catch (e) { console.warn('Could not pick the main lens', e); }
  return s;
}

/* Tiny, smoothed greyscale copy of the guide box, used to tell if the phone is moving.
   Shrinking it this far averages away fine texture (screen pixels, brushed metal) and
   the small jitter of a hand-held phone, so only real movement registers. */
function thumb(c) {
  const s = shrinkTo(c, 16), w = 64, h = 16;
  const t = document.createElement('canvas');
  t.width = w; t.height = h;
  const x = t.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(s, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = d[i * 4];
  return g;
}
/* Average change between two frames, relative to how much contrast the picture has. */
function motionBetween(a, b) {
  if (!a || !b || a.length !== b.length) return 1;
  let mean = 0;
  for (const v of a) mean += v;
  mean /= a.length;
  let sd = 0;
  for (const v of a) sd += (v - mean) ** 2;
  sd = Math.sqrt(sd / a.length);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
  return (diff / a.length) / (sd + 8);
}

const SPINNER = '<span class="spin" aria-hidden="true"></span>';
const SCAN_STATES = {
  loading: { icon: SPINNER, text: 'Getting ready…' },
  search: { icon: ICON.scan, text: 'Point at the {label}' },
  still: { icon: '<span class="still-dot" aria-hidden="true"></span>', text: 'Hold still' },
  reading: { icon: SPINNER, text: 'Reading…' },
  confirm: { icon: SPINNER, text: 'Checking…' },
  unclear: { icon: ICON.alert, text: 'Can’t make it out' },
  found: { icon: ICON.check, text: 'Got it' },
};

/* How sharp a crop is (variance of edges). Used to pick the clearest of the last few frames. */
function sharpness(c) {
  const s = shrinkTo(c, 60), w = s.width, h = s.height;
  const d = s.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let sum = 0, sum2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4;
    const v = 4 * d[i] - d[i - 4] - d[i + 4] - d[i - w * 4] - d[i + w * 4];
    sum += v; sum2 += v * v; n++;
  }
  return n ? sum2 / n - (sum / n) ** 2 : 0;
}

/* Minimum time each stage stays on screen, so you can see what's happening (ms). */
const STAGE_MIN = { loading: 0, search: 400, still: 700, reading: 900, confirm: 800, unclear: 1200, found: 0 };
const STEADY_NEED = 3;

async function openScanner(mode = 'serial') {
  if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
    $(mode === 'asset' ? '#f-asset' : '#f-serial')?.focus();
    toast('The camera isn’t available here. Type the number instead.');
    return;
  }
  const r = current;
  const label = mode === 'asset' ? 'asset number' : 'serial number';
  const d = sheet(`
    <div class="scan-stage"><video playsinline muted autoplay></video></div>
    <div class="scan-mask"><div class="scan-box${mode === 'asset' ? ' asset' : ''}" data-state="loading">
      <div class="scan-state" role="status" aria-live="polite"><span class="scan-state-icon"></span><span class="scan-state-text"></span></div>
      <svg class="scan-progress" aria-hidden="true"><rect pathLength="100"></rect></svg>
      <i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><i class="scan-line"></i></div></div>
    <div class="scan-top">
      <button class="round-btn" data-close aria-label="Close scanner">${ICON.close}</button>
      <div class="scan-title">Scan ${label}</div>
      <button class="round-btn" data-torch aria-label="Torch" aria-pressed="false" hidden>${ICON.bolt}</button>
    </div>
    <p class="scan-hint">${mode === 'asset'
      ? 'Fit the asset label inside the box.'
      : 'Fit the serial number inside the box. Hold about 15 cm away and use zoom. Too close and it blurs.<br><span class="scan-hint-tip">Tip: rest your elbows on the desk, or tap the round button to take a few quick shots.</span>'}</p>
    <div class="scan-bottom">
      <div class="big-model" hidden><em></em><i><span></span></i></div>
      <div class="zoom-row" role="radiogroup" aria-label="Zoom"></div>
      <div class="scan-result"><span class="scan-status">Starting camera…</span></div>
      <div class="scan-actions">
        <button class="text-btn" data-type>${ICON.keyboard}<span>Type</span></button>
        <button class="shutter" data-shoot aria-label="Take a few shots and read them"><span></span></button>
        ${isIOS ? `<button class="text-btn" data-livetext>${ICON.scan}<span>Scan Text</span></button>` : '<span></span>'}
      </div>
    </div>`, () => stop(), 'scanner');

  const video = $('video', d), stage = $('.scan-stage', d), box = $('.scan-box', d);
  const result = $('.scan-result', d), zoomRow = $('.zoom-row', d), torchBtn = $('[data-torch]', d);
  const stateIcon = $('.scan-state-icon', d), stateText = $('.scan-state-text', d);
  let stream, track, running = true, frozen = false, digital = 1, busy = false, bursting = false;
  let reads = [], best = null, lastThumb = null, steady = 0, misses = 0;
  let frames = []; // recent crops: { c, t, sharp }
  const resetReads = () => { reads = []; best = null; misses = 0; frames = []; };

  function stop() { running = false; cancelAnimationFrame(raf); clearInterval(ticker); stream?.getTracks().forEach(t => t.stop()); }
  $('[data-close]', d).onclick = () => d.close();
  $('[data-type]', d).onclick = () => { d.close(); setTimeout(() => $(mode === 'asset' ? '#f-asset' : '#f-serial')?.focus(), 50); };
  const lt = $('[data-livetext]', d);
  if (lt) lt.onclick = () => { d.close(); focusForScan(mode); }; // iPhone's own Scan Text, via the field

  /* ---------- What you see: stages with a minimum time each, and a border that fills smoothly ----------
     The detector below says what it *wants* to show; this part shows it at a pace you can follow. */
  const ring = $('.scan-progress', d), ringRect = $('rect', ring);
  function sizeRing() {
    const w = box.clientWidth, h = box.clientHeight;
    ring.setAttribute('viewBox', `0 0 ${w} ${h}`);
    Object.entries({ x: 1.5, y: 1.5, width: w - 3, height: h - 3, rx: 11 }).forEach(([k, v]) => ringRect.setAttribute(k, v));
  }
  sizeRing();
  window.addEventListener('resize', sizeRing);
  d.addEventListener('close', () => window.removeEventListener('resize', sizeRing));

  let shown = 'loading', shownSince = 0, want = 'loading', ringNow = 0, pendingFound = null, foundShown = '', foundTop = '', raf = 0, lastT = performance.now();
  const ORDER = ['still', 'reading', 'confirm', 'found'];
  function paintStage(s) {
    shown = s; shownSince = performance.now();
    box.dataset.state = s;
    stateIcon.innerHTML = SCAN_STATES[s].icon;
    stateText.textContent = SCAN_STATES[s].text.replace('{label}', label);
    const hint = hintFor[s];
    if (hint !== undefined && !foundShown) result.innerHTML = `<span class="scan-status">${hint}</span>`;
  }
  const hintFor = {
    search: `Line up the ${label} inside the box.`,
    still: 'Hold steady…',
    reading: 'Reading…',
    confirm: 'Checking it matches…',
    unclear: 'Can’t read it yet. Try moving back a little, a different zoom, or tilting to cut the glare.',
  };
  function ringTarget(now) {
    switch (shown) {
      case 'still': return 6 + 24 * Math.min(1, steady / STEADY_NEED);
      case 'reading': return Math.min(70, Math.max(30, ringNow) + 0.012 * (now - lastT)); // creeps forward while reading
      case 'confirm': return Math.min(92, Math.max(70, ringNow) + 0.01 * (now - lastT));
      case 'found': return 100;
      default: return 0;
    }
  }
  function frame(now, fromTimer = false) {
    if (!fromTimer) raf = requestAnimationFrame(frame);
    const dt = Math.min(fromTimer ? 1000 : 100, now - lastT); // the backup timer may run only once a second
    // Move to the next stage once the current one has been on screen long enough.
    if (want !== shown && now - shownSince >= STAGE_MIN[shown]) {
      if (want === 'found' && shown !== 'found') {
        // Step through the stages rather than jumping straight to "Got it".
        const i = ORDER.indexOf(shown);
        paintStage(i < 0 ? 'still' : ORDER[i + 1]);
      } else paintStage(want);
    }
    // Border: fills at a steady pace (about 2.5 s for a full lap), unwinds a bit faster.
    const target = ringTarget(now);
    const step = (target > ringNow ? 0.04 : 0.09) * dt;
    ringNow = target > ringNow ? Math.min(target, ringNow + step) : Math.max(target, ringNow - step);
    if (reduceMotion()) ringNow = target;
    ringRect.style.strokeDashoffset = String(100 - ringNow);
    lastT = now;
    // Show the result once the border has gone all the way round.
    if (shown === 'found' && ringNow >= 99.5 && pendingFound && foundShown !== pendingFound.list[0] + '|' + pendingFound.final) renderFound();
  }
  raf = requestAnimationFrame(frame);
  // Backup: if animation frames stop (e.g. the browser pauses them), keep the stages moving.
  const ticker = setInterval(() => { const now = performance.now(); if (now - lastT > 150) frame(now, true); }, 100);
  // Once a result is found (even while the border finishes), stay on it until "Scan again".
  function setWant(s) { if ((foundShown || pendingFound) && s !== 'found') return; want = s; }

  function showFound(list, final) {
    if (!list.length) return;
    pendingFound = { list, final };
    want = 'found';
  }
  function renderFound() {
    const { list, final } = pendingFound;
    const [top, ...rest] = list;
    if (foundTop !== top) navigator.vibrate?.(30);
    foundTop = top;
    foundShown = top + '|' + final;
    const split = key => { const i = key.indexOf(':'); return [key.slice(0, i), key.slice(i + 1)]; };
    const [kind, value] = split(top);
    const kindName = k => (k === 'asset' ? 'asset number' : 'serial number');
    result.innerHTML = `${kind !== mode ? `<div class="found-note">That’s a ${kindName(kind)}, not an ${kindName(mode)}.</div>` : ''}
      <div class="found">
      <span class="found-check">${ICON.check}</span>
      <span class="found-value mono">${esc(displayFor(kind, value))}</span>
      <button class="btn btn-prominent found-use" data-use="${esc(top)}">${kind === mode ? 'Use' : `Use as ${kind === 'asset' ? 'Asset' : 'Serial'}`}</button></div>
      ${rest.length ? `<div class="found-alt">${rest.map(v => { const [k, x] = split(v); return `<button class="chip" data-use="${esc(v)}">${esc(displayFor(k, x))}</button>`; }).join('')}</div>` : ''}
      <button class="text-link" data-retake>Not right? Scan again</button>`;
  }
  function setStatus(html) { if (!foundShown) result.innerHTML = `<span class="scan-status">${html}</span>`; }
  function restart() {
    frozen = false; video.play(); resetReads(); steady = 0; lastThumb = null;
    pendingFound = null; foundShown = ''; foundTop = ''; want = 'search'; paintStage('search');
  }
  result.addEventListener('click', e => {
    const u = e.target.closest('[data-use]');
    if (u) { const key = u.dataset.use, i = key.indexOf(':'); applyScan(r, key.slice(0, i), key.slice(i + 1)); d.close(); return; }
    if (e.target.closest('[data-retake]')) restart();
  });

  // Crop the part of the video under the guide box, at full camera resolution.
  function grab(scaleTo = 1600) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw) return null;
    const S = stage.getBoundingClientRect(), B = box.getBoundingClientRect();
    const s = Math.max(S.width / vw, S.height / vh) * digital;
    const ox = S.left + (S.width - vw * s) / 2, oy = S.top + (S.height - vh * s) / 2;
    let sx = (B.left - ox) / s, sy = (B.top - oy) / s, sw = B.width / s, sh = B.height / s;
    sx = Math.max(0, sx); sy = Math.max(0, sy); sw = Math.min(vw - sx, sw); sh = Math.min(vh - sy, sh);
    if (!(sw > 8 && sh > 4)) return null;
    const k = Math.max(1, Math.min(3, scaleTo / sw));
    const c = document.createElement('canvas');
    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c; // raw crop; reading handles smoothing and contrast
  }

  /* Read one crop with the fast model and, once downloaded, the big one. */
  const other = mode === 'asset' ? 'serial' : 'asset';
  async function readCrop(c, useBig = true) {
    const lines = await readLines(c);
    const text = lines.map(l => l.text).join('\n');
    const topOf = ls => { const a = safeCandidates(mode, ls).list, b = safeCandidates(other, ls).list; return a.length ? mode + ':' + a[0] : b.length ? other + ':' + b[0] : null; };
    const tops = [topOf(lines)];
    // The big model re-reads just the most promising line (much quicker than every line).
    if (useBig && ocrModels.big && running && /[A-Za-z0-9]{3,}/.test(text)) {
      const score = l => (candidatesFor(mode, l.text).length ? 100 : 0) + (candidatesFor(other, l.text).length ? 50 : 0) + (l.text.match(/[A-Za-z0-9]/g) || []).length;
      const key = [...lines].sort((a, b) => score(b) - score(a))[0];
      const big = await readLine(key.canvas, 'big', true);
      const bigLine = { text: big.text, pos: big.pos.map(q => key.L.x + q * key.L.w) };
      tops.push(topOf([bigLine]));
      lines.unshift(bigLine); // big model's reading listed first
    }
    const mine = safeCandidates(mode, lines), theirs = safeCandidates(other, lines);
    const list = [...mine.list.map(v => mode + ':' + v), ...theirs.list.map(v => other + ':' + v)];
    return { list, tops: tops.filter(Boolean), cutOff: mine.cutOff && !theirs.list.length, text };
  }

  /* ---------- The detector ----------
     Software stabilisation: keep the last few frames and read the sharpest one that shows the
     same view, and treat small wobbles as "still steady" instead of starting over. */
  async function loop() {
    if (!running) return;
    if (!frozen && !busy && !bursting && video.readyState >= 2) {
      busy = true;
      try {
        const c = grab(1000);
        if (c) {
          const t = thumb(c), motion = motionBetween(t, lastThumb);
          lastThumb = t;
          steady = motion < 0.4 ? Math.min(6, steady + 1) : Math.max(0, steady - 2);
          frames.push({ c, t, sharp: sharpness(c) });
          if (frames.length > 6) frames.shift();
          if (steady < STEADY_NEED) {
            setWant('still');
          } else {
            setWant(best ? 'confirm' : 'reading');
            // Clearest recent frame that still shows the same view.
            const pick = frames.filter(f => motionBetween(f.t, t) < 0.4).sort((a, b) => b.sharp - a.sharp)[0] || frames[frames.length - 1];
            let { list, tops, cutOff, text } = await readCrop(pick.c);
            // A big move during the read makes this frame untrustworthy.
            const after = grab(1000);
            if (after && motionBetween(pick.t, thumb(after)) >= 0.55) { list = []; tops = []; cutOff = false; steady = Math.max(0, steady - 2); }
            if (running && !frozen && !bursting) {
              if (cutOff && !list.length) {
                setWant('unclear'); setStatus('Part of the number is outside the box. Move back a little or zoom out so it all fits.');
              } else if (list.length) {
                misses = 0;
                reads.push(...(tops.length ? tops : [list[0]])); // one vote from each model; two must agree
                while (reads.length > 12) reads.shift();
                best = consensus(reads, best);
                if (best) showFound([best], false);
                else setWant('confirm');
              } else {
                const hasText = /[A-Za-z0-9]{3,}/.test(text);
                misses = hasText ? misses + 1 : 0;
                if (!hasText) setWant('search');
                else if (misses >= 5) setWant('unclear');
              }
            }
          }
        }
      } catch (e) {
        console.error(e);
        if (!paddle) {
          setStatus(navigator.onLine ? 'Couldn’t start the text reader. Tap Type to enter it.' : 'The first scan needs internet to download the text reader. Tap Type for now.');
          busy = false; return;
        }
      }
      busy = false;
    }
    if (running) setTimeout(loop, 110);
  }

  /* Round button: take a quick burst of shots, read the three sharpest, and go with the
     answer they agree on. Easier than holding perfectly still. */
  $('[data-shoot]', d).onclick = async () => {
    if (!paddle || bursting) return;
    bursting = true;
    while (busy) await new Promise(res => setTimeout(res, 30));
    pendingFound = null; foundShown = ''; foundTop = ''; want = 'still'; paintStage('still');
    setStatus('Taking a few shots. Hold it there…');
    const shots = [];
    for (let i = 0; i < 8 && running; i++) {
      const c = grab(1400);
      if (c) shots.push({ c, sharp: sharpness(c) });
      steady = Math.min(STEADY_NEED, i / 2.5);
      await new Promise(res => setTimeout(res, 90));
    }
    if (!running) return;
    frozen = true; video.pause();
    want = 'reading';
    const votes = new Map();
    try {
      const best3 = shots.sort((a, b) => b.sharp - a.sharp).slice(0, 3);
      for (const [n, s] of best3.entries()) {
        setStatus(`Reading shot ${n + 1} of ${best3.length}…`);
        const { list, tops } = await readCrop(s.c, n === 0); // big model on the sharpest shot only
        tops.forEach(v => votes.set(v, (votes.get(v) || 0) + 2));
        list.forEach(v => votes.set(v, (votes.get(v) || 0) + 1));
        if (!running) return;
        if (n === 0) want = 'confirm';
      }
    } catch (e) { console.error(e); }
    bursting = false;
    const sorted = [...votes.entries()].sort((a, b) => b[1] - a[1]);
    // Keep the winner, plus other answers only if they had real support and aren't just a
    // shorter piece of the winner (a partly cut-off read).
    const valueOf = k => k.slice(k.indexOf(':') + 1);
    const ranked = sorted.filter(([v, n], i) => i === 0 || (n >= 2 && !valueOf(sorted[0][0]).includes(valueOf(v)))).map(([v]) => v);
    if (ranked.length) showFound(ranked.slice(0, 3), true);
    else {
      want = 'unclear';
      result.innerHTML = `<span class="scan-status">Couldn’t read it. Move back a little, try another zoom, and keep it inside the box.</span><button class="text-link" data-retake>Try again</button>`;
    }
  };

  function setupZoom() {
    const caps = track.getCapabilities?.() || {};
    const levels = [1, 2, 3, 5];
    const hw = caps.zoom && caps.zoom.max > 1;
    const opts = hw ? levels.filter(z => z >= caps.zoom.min && z <= caps.zoom.max) : levels.slice(0, 3);
    const apply = async z => {
      if (hw) { try { await track.applyConstraints({ advanced: [{ zoom: z }] }); } catch { /* ignore */ } digital = 1; }
      else { digital = z; video.style.transform = `scale(${z})`; }
      $$('button', zoomRow).forEach(b => b.setAttribute('aria-checked', String(+b.dataset.z === z)));
      resetReads(); lastThumb = null; steady = 0;
    };
    zoomRow.innerHTML = opts.map(z => `<button role="radio" aria-checked="false" data-z="${z}">${z}×</button>`).join('');
    zoomRow.onclick = e => { const b = e.target.closest('[data-z]'); if (b) apply(+b.dataset.z); };
    apply(mode === 'asset' ? 1 : Math.min(2, opts[opts.length - 1]));
    if (caps.torch) {
      torchBtn.hidden = false;
      torchBtn.onclick = async () => {
        const on = torchBtn.getAttribute('aria-pressed') !== 'true';
        try { await track.applyConstraints({ advanced: [{ torch: on }] }); torchBtn.setAttribute('aria-pressed', String(on)); } catch { /* ignore */ }
      };
    }
    if (caps.focusMode?.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  }

  paintStage('loading');
  try {
    stream = await openBackCamera();
    if (!running) { stream.getTracks().forEach(t => t.stop()); return; }
    track = stream.getVideoTracks()[0];
    video.srcObject = stream;
    await video.play().catch(() => {});
    setupZoom();
    if (!paddle) {
      setStatus('Getting the text reader ready…');
      try {
        await getPaddle(p => { if (running) setStatus(`Downloading the text reader… ${Math.round(p * 100)}%<br><small>About 20 MB, first time only. After this it works offline.</small>`); });
      } catch (e) {
        console.error(e);
        setStatus(navigator.onLine ? 'Couldn’t load the text reader. Tap Type to enter it.' : 'The first scan needs internet to download the text reader. Tap Type for now.');
        return;
      }
    }
    if (!running) return;
    want = 'search';
    loop();
    // Fetch the big, more accurate model in the background; scanning works meanwhile.
    if (!ocrModels.big) {
      const bar = $('.big-model', d);
      bar.hidden = false;
      getModel('big', p => { bar.querySelector('span').style.width = Math.round(p * 100) + '%'; bar.querySelector('em').textContent = `Downloading high-accuracy reader… ${Math.round(p * 100)}%`; })
        .then(() => { bar.querySelector('em').textContent = 'High-accuracy reader on'; bar.querySelector('span').style.width = '100%'; setTimeout(() => { bar.hidden = true; }, 2500); })
        .catch(() => { bar.querySelector('em').textContent = 'High-accuracy reader unavailable (needs internet once)'; setTimeout(() => { bar.hidden = true; }, 4000); });
    }
  } catch (e) {
    console.error(e);
    if (!running) return;
    setStatus(e.name === 'NotAllowedError'
      ? 'Camera access is off. Allow it in Settings → Safari → Camera, or tap Type.'
      : 'Couldn’t start the camera. Tap Type to enter it.');
  }
}

/* ---------- GLPI text ---------- */
/* One-line description of the issue, e.g. "Cracked screen, corner dent. Hinge loose. Charging cable not returned." */
function issueText(r) {
  const sentences = [];
  const dmg = r.condition === 'good' ? [] : damageList(r);
  if (dmg.length) sentences.push(dmg.map((d, i) => (i ? d.toLowerCase() : d)).join(', '));
  if (r.condition !== 'good' && hasVal(r.other)) sentences.push(r.other.trim().replace(/[.\s]+$/, ''));
  if (r.cable === 'no') sentences.push('Charging cable not returned');
  if (r.adapter === 'no') sentences.push('Power adapter not returned');
  if (!sentences.length) {
    sentences.push(r.condition === 'review' ? 'Laptop under review'
      : r.condition === 'damaged' ? 'Laptop damaged' : 'Laptop returned in good condition');
  }
  return sentences.map(s => s.charAt(0).toUpperCase() + s.slice(1) + '.').join(' ');
}

/* GLPI format:
   <description>
   A: A000xxxx - SERIAL
   L: A000xxxx  (or "No loan") */
function glpiText(r) {
  return [
    issueText(r),
    `A: ${assetId(r) || 'A000????'} - ${r.serial || 'no serial'}`,
    `L: ${loanId(r)}`,
  ].join('\n');
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0';
  document.body.append(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* ignore */ }
  ta.remove();
  return ok;
}

/* ---------- PDF ---------- */
const blobToDataURL = blob => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = rej; f.readAsDataURL(blob); });
const slug = s => String(s || '').trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fileBase = r => ['Laptop-Return', assetId(r) || 'no-asset', slug(r.studentName) || 'student', new Date(r.createdAt).toISOString().slice(0, 10)].join('_');

/* The PDF keeps real text, and every answer is a fillable form field (tick boxes are real
   checkboxes), so it can be corrected later in Acrobat, Preview or the iPhone's Files app. */
async function buildPdf(r) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 16, CW = W - 2 * M, KEY = 52;
  const ink = [20, 20, 22], muted = [96, 96, 102], rule = [208, 208, 214];
  let y = M;
  const need = h => { if (y + h > H - M - 8) { doc.addPage(); y = M; } };
  const font = (style, size, color = ink) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };
  const names = new Set();
  const fieldName = base => { let n = slug(base).toLowerCase() || 'field', i = 2; const b = n; while (names.has(n)) n = b + '_' + i++; names.add(n); return n; };

  /* An editable text box showing the value. */
  const field = (name, value, x, yy, w, h, { size = 10.5, multiline = false } = {}) => {
    const f = new doc.AcroFormTextField();
    f.fieldName = fieldName(name);
    f.Rect = [x, yy, w, h];
    f.fontSize = size;
    f.multiline = multiline;
    f.value = String(value ?? '');
    doc.addField(f);
  };
  /* A real checkbox. */
  const check = (name, on, x, yy) => {
    const c = new doc.AcroFormCheckBox();
    c.fieldName = fieldName(name);
    c.Rect = [x, yy, 4.2, 4.2];
    c.appearanceState = on ? 'On' : 'Off';
    c.value = on ? 'On' : 'Off';
    doc.addField(c);
    doc.setDrawColor(...ink); doc.setLineWidth(0.3); doc.rect(x, yy, 4.2, 4.2); // visible frame when printed
  };

  const section = title => {
    need(16);
    y += 4;
    font('bold', 12); doc.text(title, M, y + 4);
    y += 6.5;
    doc.setDrawColor(...rule); doc.setLineWidth(0.3); doc.line(M, y, W - M, y);
    y += 3.5;
  };
  /* Label on the left, editable value on the right. */
  const kv = (k, v, { minLines = 1 } = {}) => {
    font('normal', 10.5);
    const text = hasVal(v) ? String(v) : '';
    const lines = Math.max(minLines, text ? doc.splitTextToSize(text, CW - KEY - 2).length : 1);
    const h = lines * 5 + 1.5;
    need(h + 1.5);
    font('normal', 10.5, muted); doc.text(k, M, y + 4.2);
    field(k, text, M + KEY, y, CW - KEY, h, { multiline: lines > 1 });
    y += h + 1.5;
  };
  const checks = (group, items, cols) => {
    const colW = CW / cols;
    items.forEach(([label, on], i) => {
      const c = i % cols;
      if (c === 0) need(7);
      check(group + ' ' + label, on, M + c * colW, y);
      font('normal', 10.5); doc.text(label, M + c * colW + 6.5, y + 3.4);
      if (c === cols - 1 || i === items.length - 1) y += 7;
    });
  };

  font('bold', 18); doc.text('Laptop Return & Damage Report', M, y + 6);
  y += 11;
  font('normal', 10, muted);
  doc.text([settings.org, `Created ${fmtLong(r.createdAt)}`].filter(Boolean).join('   ·   '), M, y + 2);
  y += 4;

  section('Student & Device Details');
  kv('Student name', r.studentName);
  kv('Asset number', assetId(r));
  kv('Serial number', r.serial);
  kv('Loan device', loanId(r));

  section('Return Checklist');
  kv('Find My removed', r.findMy ? 'Yes' : 'No');
  kv('Charging cable returned', r.cable === 'no' ? `No · ${money(num(r.cablePrice))}` : yesNo(r.cable).replace('—', ''));
  kv('Power adapter returned', r.adapter === 'no' ? `No · ${money(num(r.adapterPrice))}` : yesNo(r.adapter).replace('—', ''));

  section('Laptop Condition');
  checks('Condition', Object.entries(CONDITION).map(([k, t]) => [t, r.condition === k]), 3);

  section('Laptop Damage');
  checks('Damage', DAMAGE.map(([k, t]) => [t, !!r.damage[k]]), 2);
  kv('Other / comments', r.other, { minLines: 2 });

  section('Costs');
  const t = totals(r);
  kv('Possible cost (damage)', hasVal(r.possibleCost) ? money(t.repair) : '');
  if (r.cable === 'no') kv('Charging cable', money(t.cable));
  if (r.adapter === 'no') kv('Power adapter', money(t.adapter));
  kv('Final cost', t.manual || t.anything ? money(t.final) : '');

  section('Technician’s Recommendations');
  kv('Recommendations', r.recommendations, { minLines: 2 });
  kv('Technician', r.technician);

  // Agreement and signature stay together.
  font('normal', 9.5, muted);
  const agree = doc.splitTextToSize(AGREEMENT, CW);
  need(agree.length * 4.4 + 34 + 16);
  section('Student Agreement');
  font('normal', 9.5, muted);
  doc.text(agree, M, y + 3.4);
  y += agree.length * 4.4 + 4;
  if (r.signature) {
    const img = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = r.signature; });
    const ar = img.naturalWidth / img.naturalHeight;
    let h = 22, w = h * ar;
    if (w > 90) { w = 90; h = w / ar; }
    doc.addImage(r.signature, 'PNG', M, y + 22 - h, w, h);
    y += 22;
  } else {
    y += 16;
  }
  doc.setDrawColor(...ink); doc.setLineWidth(0.3);
  doc.line(M, y, M + 90, y); doc.line(M + 110, y, W - M, y);
  field('Signed date', r.signedAt ? fmtLong(r.signedAt) : '', M + 110, y - 6.5, CW - 110, 6);
  font('normal', 9, muted);
  doc.text('Signature', M, y + 4.5);
  doc.text('Date', M + 110, y + 4.5);
  y += 9;

  // Photos: two per row, carrying on from the signature page while there's room.
  if (r.photos.length) {
    const gap = 6, colW = (CW - gap) / 2, maxH = 62, capH = 6;
    const sized = await Promise.all(r.photos.map(async (p, i) => {
      let w = colW, h = colW * p.h / p.w;
      if (h > maxH) { h = maxH; w = maxH * p.w / p.h; }
      return { p, i, w, h, data: await blobToDataURL(p.blob) };
    }));
    const rows = [];
    for (let i = 0; i < sized.length; i += 2) rows.push(sized.slice(i, i + 2));
    const rowH = row => Math.max(...row.map(s => s.h)) + capH + 5;
    need(16 + rowH(rows[0])); // keep the heading with the first row
    section('Damage Photos');
    for (const row of rows) {
      need(rowH(row));
      row.forEach((s, c) => {
        const x = M + c * (colW + gap);
        doc.addImage(s.data, 'JPEG', x, y, s.w, s.h, undefined, 'FAST');
        font('normal', 9, muted);
        field(`Photo ${s.i + 1} note`, `Photo ${s.i + 1}${s.p.caption ? ': ' + s.p.caption : ''}`, x, y + s.h + 1, colW, capH - 1, { size: 9 });
      });
      y += rowH(row);
    }
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    font('normal', 8.5, muted);
    doc.text([assetId(r), r.studentName].filter(Boolean).join('  ·  '), M, H - 9);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 9, { align: 'right' });
  }
  return doc.output('blob');
}

/* ---------- Export ---------- */
async function exportReport(btn) {
  const r = current;
  await saveNow();
  const missing = [];
  if (!hasVal(r.studentName)) missing.push('student name');
  if (!r.asset) missing.push('asset number');
  if (!hasVal(r.serial)) missing.push('serial number');
  if (!r.condition) missing.push('condition');
  if (missing.length) {
    const ok = await confirmSheet({ title: 'Export anyway?', message: `This return has no ${listJoin(missing)}.`, confirm: 'Export Anyway' });
    if (!ok) return;
  }
  const label = btn.innerHTML;
  btn.disabled = true; btn.textContent = 'Preparing…';
  let pdf;
  try {
    await loadScript(JSPDF_URL);
    pdf = new File([await buildPdf(r)], fileBase(r) + '.pdf', { type: 'application/pdf' });
  } catch (e) {
    console.error(e);
    confirmSheet({ title: 'Couldn’t make the PDF', message: navigator.onLine ? 'Something went wrong building the report. Try again.' : 'Open the app once with internet so it can save the PDF maker for offline use, then try again.', confirm: 'OK' });
    return;
  } finally { btn.disabled = false; btn.innerHTML = label; }
  showReady(r, pdf);
}

function showReady(r, pdf) {
  const base = fileBase(r);
  const photoFiles = r.photos.map((p, i) => new File([p.blob], `${base}_photo-${i + 1}.jpg`, { type: 'image/jpeg' }));
  const shareData = withPhotos => ({ files: withPhotos ? [pdf, ...photoFiles] : [pdf], title: `Laptop return ${assetId(r)} ${r.studentName}`.trim(), text: glpiText(r) });
  const canShare = !!(navigator.canShare && navigator.canShare(shareData(false)));
  const n = photoFiles.length;
  const d = sheet(`<div class="sheet-body alert">
    <div class="ready-icon">${ICON.done}</div>
    <h2>Report ready</h2>
    <p>${esc(pdf.name)}${n ? `<br><span class="fine">The PDF includes ${n} photo${n > 1 ? 's' : ''}. Its answers can be edited later.</span>` : '<br><span class="fine">Its answers can be edited later.</span>'}</p>
    ${n && canShare ? `<div class="group" style="margin:-6px 0 16px;text-align:left"><label class="row" for="r-photos"><span class="grow">Also attach the original photos (${n})</span>
      <input id="r-photos" type="checkbox" role="switch" class="switch"></label></div>` : ''}
    <div class="sheet-actions">
      ${canShare ? `<button class="btn btn-prominent btn-block" data-share>${ICON.share}Email or Share…</button>` : ''}
      <button class="btn ${canShare ? 'btn-gray' : 'btn-prominent'} btn-block" data-save>Save PDF</button>
      <button class="btn btn-gray btn-block" data-close>Done</button>
    </div>
    ${canShare ? '<p class="fine" style="margin:16px 0 0">Choose Mail, then type who it goes to. The GLPI summary is filled in as the email text.</p>' : ''}
  </div>`);
  const markSent = async () => { r.exportedAt = new Date().toISOString(); if (current === r) { await saveNow(); updateTag(); } else await db.put(r); };
  $('[data-close]', d).onclick = () => d.close();
  $('[data-save]', d).onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(pdf); a.download = pdf.name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    markSent();
  };
  const sh = $('[data-share]', d);
  if (sh) sh.onclick = async () => {
    const data = shareData(!!$('#r-photos', d)?.checked);
    try { await navigator.share(data); await markSent(); d.close(); toast('Report sent'); }
    catch (e) { if (e.name !== 'AbortError') { console.error(e); toast('Sharing didn’t work. Try Save PDF.'); } }
  };
}

/* ---------- Start ---------- */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline support unavailable', e));
  // When a new version of the app has been downloaded, switch to it straight away (after saving),
  // unless a sheet such as the signature pad is open: then switch on the next screen change.
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => { updateReady = true; reloadIfUpdated(); });
  }
}
resumePair();
route();
