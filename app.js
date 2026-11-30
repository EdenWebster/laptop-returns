'use strict';
/* Laptop Returns — return form + damage report in one place.
   Everything is stored on this device (IndexedDB). Nothing is uploaded anywhere;
   data only leaves the phone when you export and send it yourself. */

const JSPDF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

const DAMAGE = [['bezel', 'Bezel cracks'], ['trackpad', 'Cracked trackpad'], ['screen', 'Cracked screen'], ['dent', 'Corner dent']];
const CONDITION = { good: 'Good', damaged: 'Damaged', review: 'Under review' };
const AGREEMENT = 'Upon signing this document, the laptop owner hereby agrees to the assessment and statements provided by the IT staff about the laptop’s condition. The owner further agrees to be responsible for any damage identified and will be charged for the necessary repairs.';

/* ---------- Small helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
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

function fmtDate(iso) {
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
const fmtLong = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

const ICON = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  chevron: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A2 2 0 0 1 5 6.5h2.2l1.4-2h6.8l1.4 2H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.8"/></svg>',
  photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M21 15.5l-5-5-9 9"/></svg>',
  scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 9.5v5M11 9.5v5M13.5 9.5v5M16 9.5v5"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v7A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h9"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  done: '<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="26" fill="currentColor"/><path d="M17 28.5l7.5 7.5L39.5 21" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

/* ---------- Settings (per device) ---------- */
const SETTINGS_KEY = 'laptop-returns.settings';
const DEFAULT_SETTINGS = { technician: '', org: '', cablePrice: '', adapterPrice: '', attachPhotos: true };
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
  try { await db.put(current); } catch (e) { console.error(e); toast('Couldn’t save on this device'); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
window.addEventListener('pagehide', saveNow);

async function route() {
  await saveNow();
  const m = location.hash.match(/^#\/r\/(.+)$/);
  if (m) {
    const r = await db.get(decodeURIComponent(m[1]));
    if (!r) { location.replace('#/'); return; }
    current = r;
    renderReport(true);
  } else {
    current = null;
    await renderHome();
  }
}
window.addEventListener('hashchange', route);

/* ---------- Home ---------- */
function installHint() {
  let dismissed = false;
  try { dismissed = localStorage.getItem('laptop-returns.hint') === '1'; } catch { /* ignore */ }
  if (!isIOS || isStandalone || dismissed) return '';
  return `<div class="hint"><div>Install it: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>. It opens like an app and works without internet.</div>
    <button class="icon-btn" data-act="hide-hint" aria-label="Hide tip">${ICON.close}</button></div>`;
}

function reportList(title, items) {
  if (!items.length) return '';
  return `<section><h2 class="group-header">${title}</h2><ul class="group" role="list">${items.map(r => {
    const sub = [assetId(r) || 'No asset number', CONDITION[r.condition], fmtDate(r.updatedAt)].filter(Boolean).join(' · ');
    return `<li><a class="row row-link" href="#/r/${encodeURIComponent(r.id)}">
      <span class="row-main"><span class="row-title">${esc(r.studentName || 'Unnamed student')}</span><span class="row-sub">${esc(sub)}</span></span>
      ${r.photos?.length ? `<span class="row-badge" aria-label="${r.photos.length} photos">${ICON.photo}${r.photos.length}</span>` : ''}${ICON.chevron}</a></li>`;
  }).join('')}</ul></section>`;
}

async function renderHome() {
  revokeAll();
  const all = (await db.all()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const open = all.filter(r => !r.exportedAt), sent = all.filter(r => r.exportedAt);
  document.title = 'Laptop Returns';
  app.innerHTML = `
    <header class="nav"><div class="nav-inner"><span></span><span></span>
      <button class="icon-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button></div></header>
    <main class="page">
      <h1 class="large-title">Returns</h1>
      ${installHint()}
      <div class="home-actions"><button class="btn btn-prominent btn-block" data-act="new">${ICON.plus}New Return</button></div>
      ${reportList('In progress', open)}
      ${reportList('Exported', sent)}
      ${all.length ? '' : '<p class="empty">No returns yet.<br>Tap New Return when a student hands in their laptop.</p>'}
    </main>`;
  window.scrollTo(0, 0);
}

/* ---------- Report form ---------- */
const seg = (name, opts, val, labelledby, full = false) =>
  `<div class="seg${full ? ' full' : ''}" role="radiogroup" aria-labelledby="${labelledby}">${opts.map(([v, t]) =>
    `<button type="button" role="radio" aria-checked="${val === v}" data-seg="${name}" data-val="${v}">${t}</button>`).join('')}</div>`;

const moneyField = (label, f, val, id) =>
  `<label class="row field" for="${id}"><span class="row-label">${label}</span><span class="prefix" aria-hidden="true">$</span>
   <input id="${id}" data-f="${f}" value="${esc(val)}" inputmode="decimal" placeholder="0.00" autocomplete="off" class="mono"></label>`;

function sectionDetails(r) {
  return `<section><h2 class="group-header">Student and device</h2><div class="group">
    <label class="row field" for="f-name"><span class="row-label">Student name</span>
      <input id="f-name" data-f="studentName" value="${esc(r.studentName)}" placeholder="Full name" autocapitalize="words" autocomplete="off" enterkeyhint="next"></label>
    <label class="row field" for="f-asset"><span class="row-label">Asset number</span><span class="prefix" aria-hidden="true">A000</span>
      <input id="f-asset" data-f="asset" value="${esc(r.asset)}" inputmode="numeric" pattern="[0-9]*" placeholder="1234" autocomplete="off" class="mono" aria-describedby="asset-hint" enterkeyhint="next"></label>
    <div class="row field"><label class="row-label" for="f-serial">Serial number</label>
      <input id="f-serial" data-f="serial" value="${esc(r.serial)}" placeholder="C02XXXXXXXXX" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" class="mono" enterkeyhint="done">
      <button type="button" class="icon-btn tinted" data-act="scan" aria-label="Scan serial number with the camera">${ICON.scan}</button></div>
    <label class="row" for="f-loan-switch"><span class="grow">Loan device given</span>
      <input id="f-loan-switch" type="checkbox" role="switch" class="switch" data-fb="loan" ${r.loan ? 'checked' : ''}></label>
    ${r.loan ? `<label class="row field" for="f-loan"><span class="row-label">Loan asset</span><span class="prefix" aria-hidden="true">A000</span>
      <input id="f-loan" data-f="loanAsset" value="${esc(r.loanAsset)}" inputmode="numeric" pattern="[0-9]*" placeholder="1234" autocomplete="off" class="mono" aria-label="Loan asset number after A000"></label>` : ''}
  </div><p class="group-footer" id="asset-hint">Type only the digits after A000. Tip: on iPhone, tap and hold the serial field and choose Scan Text.</p></section>`;
}

function sectionChecklist(r) {
  return `<section><h2 class="group-header">Return checklist</h2><div class="group">
    <label class="row" for="f-findmy"><span class="grow">Find My removed</span>
      <input id="f-findmy" type="checkbox" role="switch" class="switch" data-fb="findMy" ${r.findMy ? 'checked' : ''}></label>
    <div class="row"><span class="grow" id="l-cable">Charging cable returned</span>${seg('cable', [['yes', 'Yes'], ['no', 'No']], r.cable, 'l-cable')}</div>
    ${r.cable === 'no' ? moneyField('Cable price', 'cablePrice', r.cablePrice, 'f-cable-price') : ''}
    <div class="row"><span class="grow" id="l-adapter">Power adapter returned</span>${seg('adapter', [['yes', 'Yes'], ['no', 'No']], r.adapter, 'l-adapter')}</div>
    ${r.adapter === 'no' ? moneyField('Adapter price', 'adapterPrice', r.adapterPrice, 'f-adapter-price') : ''}
  </div><p class="group-footer">Find My removed means the device is unlinked from the student’s account.</p></section>`;
}

function sectionCondition(r) {
  return `<section><h2 class="group-header" id="l-cond">Laptop condition</h2><div class="group">
    <div class="row">${seg('condition', [['good', 'Good'], ['damaged', 'Damaged'], ['review', 'Under review']], r.condition, 'l-cond', true)}</div>
  </div></section>`;
}

function sectionDamage(r) {
  if (r.condition === 'good') return '';
  return `<section><h2 class="group-header">Laptop damage</h2><div class="group">
    ${DAMAGE.map(([k, t]) => `<button type="button" class="row check" role="checkbox" aria-checked="${!!r.damage[k]}" data-dmg="${k}">
      <span class="grow">${t}</span><span class="checkmark">${ICON.check}</span></button>`).join('')}
    <div class="row"><textarea data-f="other" rows="3" aria-label="Other damage or comments" placeholder="Other damage or comments: screen, keyboard, casing, ports, hinges…">${esc(r.other)}</textarea></div>
  </div></section>`;
}

function sectionPhotos(r) {
  return `<section><h2 class="group-header">Photos</h2><div class="group"><div class="photo-grid">
    ${r.photos.map((p, i) => `<button type="button" class="thumb" data-act="photo" data-id="${p.id}" aria-label="Photo ${i + 1}${p.caption ? ': ' + esc(p.caption) : ''}">
      <img src="${objURL(p.blob)}" alt="">${p.caption ? `<span class="note-dot">${ICON.note}</span>` : ''}</button>`).join('')}
    <label class="thumb add">${ICON.camera}<span>Take photo</span><input type="file" accept="image/*" capture="environment" data-photo-input class="vh"></label>
    <label class="thumb add">${ICON.photo}<span>From library</span><input type="file" accept="image/*" multiple data-photo-input class="vh"></label>
  </div></div><p class="group-footer">${r.photos.length ? 'Tap a photo to add a note or remove it.' : 'Photograph each area of damage. Photos are saved in the PDF.'}</p></section>`;
}

function costBreakdown(r) {
  const t = totals(r);
  if (t.manual) return `Final cost was changed by hand. The calculated amount is ${money(t.calculated)}.`;
  const parts = [`damage ${money(t.repair)}`];
  if (r.cable === 'no') parts.push(`charging cable ${money(t.cable)}`);
  if (r.adapter === 'no') parts.push(`power adapter ${money(t.adapter)}`);
  return `Final cost is worked out for you: ${parts.join(' + ')}. Type over it if the final price is different.`;
}
const finalShown = r => { const t = totals(r); return t.manual ? r.finalCost : (t.anything ? t.calculated.toFixed(2) : ''); };

function sectionCosts(r) {
  const t = totals(r);
  return `<section><h2 class="group-header">Costs</h2><div class="group">
    ${moneyField('Possible cost', 'possibleCost', r.possibleCost, 'f-possible')}
    <label class="row field" for="f-final"><span class="row-label"><strong>Final cost</strong></span><span class="prefix" aria-hidden="true">$</span>
      <input id="f-final" data-f="finalCost" value="${esc(finalShown(r))}" inputmode="decimal" placeholder="0.00" autocomplete="off" class="mono total" aria-describedby="cost-hint"></label>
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
  return `<section><h2 class="group-header">Technician</h2><div class="group">
    <div class="row"><textarea data-f="recommendations" rows="3" aria-label="Technician’s recommendations" placeholder="Recommendations, e.g. replace top case, send for screen repair…">${esc(r.recommendations)}</textarea></div>
    <label class="row field" for="f-tech"><span class="row-label">Technician</span>
      <input id="f-tech" data-f="technician" value="${esc(r.technician)}" placeholder="Your name" autocapitalize="words" autocomplete="off"></label>
  </div></section>`;
}

function sectionSign(r) {
  return `<section><h2 class="group-header">Student sign-off</h2><div class="group">
    <div class="row"><p class="agreement" style="margin:0">${AGREEMENT}</p></div>
    ${r.signature
      ? `<div class="row"><img class="sig-preview" src="${r.signature}" alt="Student signature"></div>
         <div class="row"><span class="grow">Signed</span><span class="value">${fmtLong(r.signedAt)}</span></div>
         <button type="button" class="row center" data-act="sign">Sign Again</button>`
      : `<button type="button" class="row center" data-act="sign">Add Student Signature</button>`}
  </div><p class="group-footer">Optional if the student signs the printed form instead.</p></section>`;
}

function renderReport(top = false) {
  const r = current;
  const y = window.scrollY;
  revokeAll();
  document.title = (r.studentName || 'New Return') + ' · Laptop Returns';
  app.innerHTML = `
    <header class="nav bordered"><div class="nav-inner">
      <a class="back" href="#/">${ICON.back}<span>Returns</span></a>
      <span class="nav-title" id="nav-title">${esc(r.studentName || 'New Return')}</span><span></span></div></header>
    <main class="page with-toolbar">
      ${sectionDetails(r)}${sectionChecklist(r)}${sectionCondition(r)}${sectionDamage(r)}${sectionPhotos(r)}${sectionCosts(r)}${sectionTech(r)}${sectionSign(r)}
      <section style="margin-top:32px"><div class="group"><button type="button" class="row destructive" data-act="delete">Delete Return</button></div></section>
    </main>
    <footer class="toolbar"><div class="toolbar-inner">
      <button type="button" class="btn btn-gray" data-act="glpi">${ICON.copy}Copy for GLPI</button>
      <button type="button" class="btn btn-prominent" data-act="export">${ICON.share}Export</button>
    </div></footer>`;
  window.scrollTo(0, top ? 0 : y);
}

/* ---------- Events ---------- */
app.addEventListener('input', e => {
  const t = e.target, f = t.dataset.f;
  if (!current || !f) return;
  let v = t.value;
  if (f === 'asset' || f === 'loanAsset') {
    const clean = v.replace(/^A0*/i, '').replace(/\D/g, '');
    if (clean !== v) t.value = clean;
    v = clean;
  } else if (f === 'serial') {
    const clean = v.toUpperCase().replace(/\s+/g, '');
    if (clean !== v) { const pos = t.selectionStart; t.value = clean; try { t.setSelectionRange(pos, pos); } catch { /* ignore */ } }
    v = clean;
  }
  current[f] = v;
  if (f === 'studentName') { $('#nav-title').textContent = v || 'New Return'; document.title = (v || 'New Return') + ' · Laptop Returns'; }
  if (/Price|Cost/.test(f)) updateCosts(f === 'finalCost');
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
  }
  if (t.matches('[data-photo-input]')) { const files = [...t.files]; t.value = ''; addPhotos(files); }
});

app.addEventListener('click', async e => {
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
    queueSave();
    return;
  }
  switch (b.dataset.act) {
    case 'new': { const r = newReport(); await db.put(r); location.hash = '#/r/' + encodeURIComponent(r.id); break; }
    case 'settings': openSettings(); break;
    case 'reset-final': current.finalCost = ''; queueSave(); updateCosts(); toast('Final cost recalculated'); break;
    case 'hide-hint': try { localStorage.setItem('laptop-returns.hint', '1'); } catch { /* ignore */ } b.closest('.hint').remove(); break;
    case 'scan': $('#scanInput').click(); break;
    case 'photo': openPhoto(b.dataset.id); break;
    case 'sign': openSignature(); break;
    case 'glpi': copyText(glpiText(current)).then(ok => toast(ok ? 'Copied. Paste it into the GLPI ticket.' : 'Couldn’t copy on this device')); break;
    case 'export': exportReport(b); break;
    case 'delete': {
      const ok = await confirmSheet({ title: 'Delete this return?', message: 'The form, photos and signature will be removed from this phone. This can’t be undone.', confirm: 'Delete Return', destructive: true });
      if (ok) { const id = current.id; current = null; await db.del(id); location.hash = '#/'; toast('Return deleted'); }
      break;
    }
  }
});

$('#scanInput').addEventListener('change', e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f && current) runScan(f);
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

function sheet(html, onClose) {
  const d = document.createElement('dialog');
  d.className = 'sheet';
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
function openSettings() {
  const d = sheet(`<div class="sheet-body">
    <div class="sheet-head"><span></span><h2>Settings</h2><button class="link strong" data-done>Done</button></div>
    <h3 class="group-header">Defaults for new returns</h3><div class="group">
      <label class="row field" for="s-tech"><span class="row-label">Technician</span><input id="s-tech" value="${esc(settings.technician)}" placeholder="Your name" autocapitalize="words" autocomplete="name"></label>
      <label class="row field" for="s-org"><span class="row-label">School</span><input id="s-org" value="${esc(settings.org)}" placeholder="Shown on the PDF" autocapitalize="words"></label>
    </div>
    <h3 class="group-header">Prices filled in when an item is missing</h3><div class="group">
      ${moneyField('Charging cable', '', settings.cablePrice, 's-cable')}
      ${moneyField('Power adapter', '', settings.adapterPrice, 's-adapter')}
    </div>
    <h3 class="group-header">Export</h3><div class="group">
      <label class="row" for="s-photos"><span class="grow">Attach photos separately</span><input id="s-photos" type="checkbox" role="switch" class="switch" ${settings.attachPhotos ? 'checked' : ''}></label>
    </div><p class="group-footer">Photos are always inside the PDF. Turn this on to also attach the original photos, for example to add them to the GLPI ticket.</p>
    <p class="group-footer" style="margin-top:22px">Returns are saved only on this phone. Nothing is uploaded until you export and send it yourself.</p>
  </div>`, () => {
    settings = {
      technician: $('#s-tech', d).value.trim(), org: $('#s-org', d).value.trim(),
      cablePrice: $('#s-cable', d).value.trim(), adapterPrice: $('#s-adapter', d).value.trim(),
      attachPhotos: $('#s-photos', d).checked,
    };
    storeSettings();
  });
  $('[data-done]', d).onclick = () => d.close();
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

/* ---------- Signature ---------- */
function openSignature() {
  const r = current;
  const d = sheet(`<div class="sheet-body">
    <div class="sheet-head"><button class="link" data-cancel>Cancel</button><h2>Student Signature</h2><button class="link strong" data-save>Done</button></div>
    <p class="agreement">${AGREEMENT}</p>
    <div class="sig-pad"><canvas role="img" aria-label="Signature pad. Sign with your finger."></canvas><span class="sig-line">Sign above the line</span></div>
    <button class="link" data-clear>Clear</button>
  </div>`);
  const c = $('canvas', d), ctx = c.getContext('2d');
  let drawing = false, drawn = false, last = null;
  const setup = () => {
    const rect = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    c.width = Math.round(rect.width * dpr); c.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 2.6; ctx.strokeStyle = '#111';
    drawn = false;
  };
  requestAnimationFrame(setup);
  const pt = e => { const b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  c.addEventListener('pointerdown', e => { drawing = true; last = pt(e); c.setPointerCapture(e.pointerId); e.preventDefault(); });
  c.addEventListener('pointermove', e => {
    if (!drawing) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    ctx.beginPath(); ctx.moveTo(last.x, last.y);
    for (const ev of evs.length ? evs : [e]) { const p = pt(ev); ctx.lineTo(p.x, p.y); last = p; }
    ctx.stroke(); drawn = true;
  });
  const end = () => { drawing = false; };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  $('[data-clear]', d).onclick = setup;
  $('[data-cancel]', d).onclick = () => d.close();
  $('[data-save]', d).onclick = async () => {
    if (drawn) {
      r.signature = c.toDataURL('image/png');
      r.signedAt = new Date().toISOString();
      if (current === r) { await saveNow(); renderReport(); }
      toast('Signature saved');
    }
    d.close();
  };
}

/* ---------- Serial number scanning (offline after first use) ---------- */
const scripts = {};
function loadScript(src) {
  return scripts[src] ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.crossOrigin = 'anonymous'; s.onload = res;
    s.onerror = () => { delete scripts[src]; s.remove(); rej(new Error('Could not load ' + src)); };
    document.head.append(s);
  });
}

let ocrWorker, ocrProgress = () => {};
async function getOcr() {
  if (ocrWorker) return ocrWorker;
  await loadScript(TESSERACT_URL);
  ocrWorker = await Tesseract.createWorker('eng', 1, { logger: m => ocrProgress(m) });
  await ocrWorker.setParameters({ tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:', tessedit_pageseg_mode: '11' });
  return ocrWorker;
}

function serialCandidates(text) {
  const out = [];
  for (let tok of text.toUpperCase().split(/[^A-Z0-9]+/)) {
    tok = tok.replace(/^(SERIAL|SER|SN|S)(?=[A-Z0-9]{10,12}$)/, '');
    if (tok.length < 8 || tok.length > 14 || !/\d/.test(tok) || !/[A-Z]/.test(tok)) continue;
    tok = tok.replace(/O/g, '0').replace(/I/g, '1'); // Apple serials never use O or I
    if (!out.includes(tok)) out.push(tok);
  }
  const score = s => (s.length === 10 || s.length === 12 ? 2 : 0) + (/^[A-Z]\d{2}/.test(s) ? 1 : 0);
  return out.sort((a, b) => score(b) - score(a)).slice(0, 6);
}

async function runScan(file) {
  const r = current;
  const url = URL.createObjectURL(file);
  const d = sheet(`<div class="sheet-body">
    <div class="sheet-head"><button class="link" data-cancel>Cancel</button><h2>Scan Serial Number</h2><span></span></div>
    <img class="scan-preview" src="${url}" alt="Photo of the serial number label">
    <p class="scan-status" role="status">Reading the photo…</p><progress max="1" value="0"></progress>
    <div class="chips"></div>
    <p class="fine">For the best result, fill the photo with the serial number in good light. You can also type it, or tap and hold the field and choose Scan Text.</p>
  </div>`, () => { URL.revokeObjectURL(url); ocrProgress = () => {}; });
  const status = $('.scan-status', d), bar = $('progress', d), chips = $('.chips', d);
  $('[data-cancel]', d).onclick = () => d.close();
  ocrProgress = m => {
    if (m.status === 'recognizing text') { status.textContent = 'Reading the photo…'; bar.value = m.progress; }
    else if (/load|download/i.test(m.status)) status.textContent = 'Getting the text reader ready… (first time only)';
  };
  try {
    const { blob } = await compressImage(file, 2000, 0.9);
    const worker = await getOcr();
    const { data } = await worker.recognize(blob);
    if (!d.open) return;
    bar.remove();
    const found = serialCandidates(data.text);
    if (!found.length) { status.textContent = 'No serial number found. Try a closer photo, or type it in.'; return; }
    status.textContent = found.length === 1 ? 'Is this the serial number?' : 'Tap the serial number:';
    chips.innerHTML = found.map(s => `<button class="chip" data-v="${s}">${s}</button>`).join('');
    chips.onclick = e => {
      const b = e.target.closest('.chip');
      if (!b) return;
      r.serial = b.dataset.v;
      if (current === r) { const f = $('#f-serial'); if (f) f.value = r.serial; saveNow(); }
      d.close();
      toast('Serial number added. Check it matches the label.');
    };
  } catch (e) {
    console.error(e);
    if (!d.open) return;
    bar.remove();
    status.textContent = navigator.onLine
      ? 'Couldn’t read the photo. Try again, or type the serial number.'
      : 'The first scan needs internet to download the text reader. Type the serial number for now.';
  }
}

/* ---------- GLPI text ---------- */
function damageList(r) { return DAMAGE.filter(([k]) => r.damage[k]).map(([, t]) => t); }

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

async function buildPdf(r) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 16, CW = W - 2 * M, KEY = 52;
  const ink = [20, 20, 22], muted = [96, 96, 102], rule = [208, 208, 214];
  let y = M;
  const need = h => { if (y + h > H - M - 8) { doc.addPage(); y = M; } };
  const font = (style, size, color = ink) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };

  const section = title => {
    need(16);
    y += 4;
    font('bold', 12); doc.text(title, M, y + 4);
    y += 6.5;
    doc.setDrawColor(...rule); doc.setLineWidth(0.3); doc.line(M, y, W - M, y);
    y += 4.5;
  };
  const kv = (k, v, bold = false) => {
    font('normal', 10.5);
    const lines = doc.splitTextToSize(String(hasVal(v) ? v : '—'), CW - KEY);
    need(lines.length * 5 + 1.6);
    font('normal', 10.5, muted); doc.text(k, M, y + 3.6);
    font(bold ? 'bold' : 'normal', 10.5); doc.text(lines, M + KEY, y + 3.6);
    y += lines.length * 5 + 1.6;
  };
  const box = (x, yy, on) => {
    doc.setDrawColor(...ink); doc.setLineWidth(0.35); doc.rect(x, yy, 3.8, 3.8);
    if (on) { doc.setLineWidth(0.7); doc.line(x + 0.8, yy + 2, x + 1.6, yy + 3); doc.line(x + 1.6, yy + 3, x + 3.1, yy + 0.8); }
  };
  const boxes = (items, cols) => {
    const colW = CW / cols;
    items.forEach(([label, on], i) => {
      const c = i % cols;
      if (c === 0) need(7);
      box(M + c * colW, y, on);
      font('normal', 10.5); doc.text(label, M + c * colW + 6, y + 3.2);
      if (c === cols - 1 || i === items.length - 1) y += 7;
    });
  };

  // Header
  font('bold', 18); doc.text('Laptop Return & Damage Report', M, y + 6);
  y += 11;
  font('normal', 10, muted);
  doc.text([settings.org, `Created ${fmtLong(r.createdAt)}`, r.technician && `Technician: ${r.technician}`].filter(Boolean).join('   ·   '), M, y + 2);
  y += 5;

  section('Student & Device Details');
  kv('Student name', r.studentName);
  kv('Asset number', assetId(r));
  kv('Serial number', r.serial);
  kv('Loan device', loanId(r));

  section('Return Checklist');
  kv('Find My removed', r.findMy ? 'Yes (device unlinked from student’s account)' : 'No');
  kv('Charging cable returned', r.cable === 'no' ? `No  ·  Price ${money(num(r.cablePrice))}` : yesNo(r.cable));
  kv('Power adapter returned', r.adapter === 'no' ? `No  ·  Price ${money(num(r.adapterPrice))}` : yesNo(r.adapter));

  section('Laptop Condition');
  boxes(Object.entries(CONDITION).map(([k, t]) => [t, r.condition === k]), 3);

  section('Laptop Damage');
  boxes(DAMAGE.map(([k, t]) => [t, !!r.damage[k]]), 2);
  y += 1;
  kv('Other / comments', r.other);

  section('Costs');
  const t = totals(r);
  kv('Possible cost (damage)', hasVal(r.possibleCost) ? money(t.repair) : '');
  if (r.cable === 'no') kv('Charging cable', money(t.cable));
  if (r.adapter === 'no') kv('Power adapter', money(t.adapter));
  kv('Final cost', t.manual || t.anything ? money(t.final) : '', true);

  section('Technician’s Recommendations');
  kv('Recommendations', r.recommendations);
  kv('Technician', r.technician);

  font('normal', 9.5, muted);
  const agree = doc.splitTextToSize(AGREEMENT, CW);
  need(agree.length * 4.4 + 34 + 16); // keep the heading with the agreement and signature
  section('Student Agreement');
  font('normal', 9.5, muted);
  doc.text(agree, M, y + 3.4);
  y += agree.length * 4.4 + 4;
  if (r.signature) {
    const img = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = r.signature; });
    const h = 24, w = Math.min(90, h * img.naturalWidth / img.naturalHeight);
    doc.addImage(r.signature, 'PNG', M, y, w, h);
    y += h;
  } else {
    y += 18;
  }
  doc.setDrawColor(...ink); doc.setLineWidth(0.3);
  doc.line(M, y, M + 90, y); doc.line(M + 110, y, W - M, y);
  font('normal', 9, muted);
  doc.text('Signature', M, y + 4.5);
  doc.text('Date', M + 110, y + 4.5);
  if (r.signedAt) { font('normal', 10.5); doc.text(fmtLong(r.signedAt), M + 110, y - 2); }
  y += 8;

  // Photos: two per page
  if (r.photos.length) {
    doc.addPage(); y = M;
    font('bold', 14); doc.text('Damage Photos', M, y + 5);
    y += 10;
    const maxH = 112;
    for (const [i, p] of r.photos.entries()) {
      let w = CW, h = CW * p.h / p.w;
      if (h > maxH) { h = maxH; w = maxH * p.w / p.h; }
      need(h + 12);
      doc.addImage(await blobToDataURL(p.blob), 'JPEG', M, y, w, h, undefined, 'FAST');
      y += h + 4.5;
      font('normal', 9.5, muted);
      const cap = doc.splitTextToSize(`Photo ${i + 1}${p.caption ? ': ' + p.caption : ''}`, CW);
      doc.text(cap, M, y);
      y += cap.length * 4.2 + 6;
    }
  }

  // Footer on every page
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
  let files;
  try {
    await loadScript(JSPDF_URL);
    const base = fileBase(r);
    files = [new File([await buildPdf(r)], base + '.pdf', { type: 'application/pdf' })];
    if (settings.attachPhotos) r.photos.forEach((p, i) => files.push(new File([p.blob], `${base}_photo-${i + 1}.jpg`, { type: 'image/jpeg' })));
  } catch (e) {
    console.error(e);
    confirmSheet({ title: 'Couldn’t make the PDF', message: navigator.onLine ? 'Something went wrong building the report. Try again.' : 'Open the app once with internet so it can save the PDF maker for offline use, then try again.', confirm: 'OK' });
    return;
  } finally { btn.disabled = false; btn.innerHTML = label; }
  showReady(r, files);
}

function showReady(r, files) {
  const shareData = { files, title: `Laptop return ${assetId(r)} ${r.studentName}`.trim(), text: glpiText(r) };
  const canShare = !!(navigator.canShare && navigator.canShare(shareData));
  const extra = files.length - 1;
  const d = sheet(`<div class="sheet-body alert">
    <div class="ready-icon">${ICON.done}</div>
    <h2>Report ready</h2>
    <p>${esc(files[0].name)}${extra ? `<br>plus ${extra} photo${extra > 1 ? 's' : ''}` : ''}</p>
    <div class="sheet-actions">
      ${canShare ? `<button class="btn btn-prominent btn-block" data-share>${ICON.share}Email or Share…</button>` : ''}
      <button class="btn ${canShare ? 'btn-gray' : 'btn-prominent'} btn-block" data-save>Save PDF</button>
      <button class="btn btn-gray btn-block" data-close>Done</button>
    </div>
    ${canShare ? '<p class="fine" style="margin:16px 0 0">Choose Mail, then type who it goes to. The form details are filled in as the email text.</p>' : ''}
  </div>`);
  const markSent = async () => { r.exportedAt = new Date().toISOString(); if (current === r) await saveNow(); else await db.put(r); };
  $('[data-close]', d).onclick = () => d.close();
  $('[data-save]', d).onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(files[0]); a.download = files[0].name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    markSent();
  };
  const sh = $('[data-share]', d);
  if (sh) sh.onclick = async () => {
    try { await navigator.share(shareData); await markSent(); d.close(); toast('Report sent'); }
    catch (e) { if (e.name !== 'AbortError') { console.error(e); toast('Sharing didn’t work. Try Save PDF.'); } }
  };
}

/* ---------- Start ---------- */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline support unavailable', e));
}
route();
