import {
  ALL_CODES, FLOWER_CODES, WINDS, WIND_NAMES, SUIT_NAMES, analyzeHand, tileName, codeToIndex, indexToCode, setTiles,
} from './engine.js';

const $ = (id) => document.getElementById(id);
const state = {
  minPoints: 3,
  round: 'E',
  seat: 'E',
  hand: [],
  exposed: [], // {kind, tile}
  flowers: [],
  pickMode: 'hand',
};

// ---------- persistence ----------
try {
  const saved = JSON.parse(localStorage.getItem('mj-settings') || '{}');
  Object.assign(state, {
    minPoints: saved.minPoints ?? state.minPoints,
    round: saved.round ?? state.round,
    seat: saved.seat ?? state.seat,
  });
} catch { /* ignore */ }
const saveSettings = () => localStorage.setItem('mj-settings', JSON.stringify({ minPoints: state.minPoints, round: state.round, seat: state.seat }));

// ---------- tile rendering ----------
const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const HONOR_GLYPH = { E: '東', S: '南', W: '西', N: '北', RD: '中', GD: '發', WD: '' };
const FLOWER_GLYPH = { F1: '梅', F2: '蘭', F3: '菊', F4: '竹', S1: '春', S2: '夏', S3: '秋', S4: '冬' };

function tileEl(code, { small = false, onClick = null, need = false } = {}) {
  const el = document.createElement(onClick ? 'button' : 'div');
  if (onClick) { el.type = 'button'; el.addEventListener('click', onClick); }
  el.className = 'tile' + (small ? ' sm' : '') + (need ? ' need' : '') + (onClick ? '' : ' static');
  el.title = tileName(code);
  el.setAttribute('aria-label', tileName(code));
  let big = '';
  let cap = '';
  if (/^[1-9][mps]$/.test(code)) {
    const r = Number(code[0]);
    const s = code[1];
    el.classList.add(s);
    big = s === 'm' ? CN_NUM[r - 1] : String(r);
    cap = s === 'm' ? '萬' : s === 'p' ? 'coin' : 'bam';
  } else if (WINDS.includes(code)) {
    el.classList.add('wind');
    big = HONOR_GLYPH[code];
    cap = WIND_NAMES[code];
  } else if (['RD', 'GD', 'WD'].includes(code)) {
    el.classList.add(code);
    big = HONOR_GLYPH[code];
    cap = code === 'RD' ? 'red' : code === 'GD' ? 'green' : 'white';
  } else {
    el.classList.add(code[0] === 'F' ? 'flowerF' : 'flowerS');
    big = code[1];
    cap = FLOWER_GLYPH[code];
  }
  const b = document.createElement('span'); b.className = 'big'; b.textContent = big;
  const c = document.createElement('span'); c.className = 'small'; c.textContent = cap;
  el.append(b, c);
  return el;
}

// ---------- settings UI ----------
function renderSeg(container, options, value, onPick) {
  container.replaceChildren();
  for (const [val, label] of options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(val === value));
    b.textContent = label;
    b.addEventListener('click', () => onPick(val));
    container.append(b);
  }
}
function renderSettings() {
  $('minPoints').value = state.minPoints;
  const opts = WINDS.map((w) => [w, WIND_NAMES[w]]);
  renderSeg($('roundWind'), opts, state.round, (v) => { state.round = v; saveSettings(); renderSettings(); });
  renderSeg($('seatWind'), opts, state.seat, (v) => { state.seat = v; saveSettings(); renderSettings(); });
}
$('minPoints').addEventListener('input', (e) => {
  state.minPoints = Math.max(0, Number(e.target.value) || 0);
  saveSettings();
});

// ---------- tiles editor ----------
const PICK_MODES = [
  ['hand', 'Add to hand'],
  ['pung', 'Revealed Pung'],
  ['kong', 'Revealed Kong'],
  ['chow', 'Revealed Chow'],
  ['flower', 'Flowers'],
];
function renderPicker() {
  renderSeg($('pickMode'), PICK_MODES, state.pickMode, (v) => { state.pickMode = v; renderPicker(); });
  const pal = $('palette');
  pal.replaceChildren();
  let codes = state.pickMode === 'flower' ? FLOWER_CODES : ALL_CODES;
  if (state.pickMode === 'chow') codes = ALL_CODES.filter((c) => /^[1-7][mps]$/.test(c));
  for (const code of codes) {
    pal.append(tileEl(code, { onClick: () => addTile(code) }));
  }
}
function addTile(code) {
  switch (state.pickMode) {
    case 'hand': state.hand.push(code); break;
    case 'flower': if (!state.flowers.includes(code)) state.flowers.push(code); break;
    default: state.exposed.push({ kind: state.pickMode, tile: code });
  }
  renderTiles();
}
const sortCodes = (arr) => arr.sort((a, b) => codeToIndex(a) - codeToIndex(b));
function renderTiles() {
  const hand = $('handTiles');
  hand.replaceChildren(...state.hand.map((code, i) => tileEl(code, {
    onClick: () => { state.hand.splice(i, 1); renderTiles(); },
  })));
  const exp = $('exposedTiles');
  exp.replaceChildren(...state.exposed.map((s, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'set';
    wrap.title = 'Tap to remove this set';
    const idx = codeToIndex(s.tile);
    for (const t of setTiles({ kind: s.kind, tile: idx })) {
      wrap.append(tileEl(indexToCode(t), { onClick: () => { state.exposed.splice(i, 1); renderTiles(); } }));
    }
    return wrap;
  }));
  $('flowerTiles').replaceChildren(...state.flowers.map((code, i) => tileEl(code, {
    onClick: () => { state.flowers.splice(i, 1); renderTiles(); },
  })));
  const expected = 13 - state.exposed.length * 3;
  const n = state.hand.length;
  const ok = n === expected || n === expected + 1;
  const cnt = $('handCount');
  cnt.textContent = `(${n} tiles${ok ? '' : `, expected ${expected} or ${expected + 1}`})`;
  cnt.className = 'count' + (ok ? '' : ' bad');
}
function showTilesCard() {
  $('tilesCard').hidden = false;
  renderPicker();
  renderTiles();
}
$('manualBtn').addEventListener('click', () => { showTilesCard(); $('tilesCard').scrollIntoView({ behavior: 'smooth' }); });
$('sortBtn').addEventListener('click', () => { sortCodes(state.hand); sortCodes(state.flowers); renderTiles(); });
$('clearBtn').addEventListener('click', () => { state.hand = []; state.exposed = []; state.flowers = []; renderTiles(); $('resultsCard').hidden = true; });

// ---------- photo ----------
async function downscale(file, maxSide = 1600) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  return { dataUrl, base64: dataUrl.split(',')[1] };
}

$('fileInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const status = $('photoStatus');
  status.className = 'status';
  status.textContent = 'Reading your tiles… this can take 10 to 30 seconds.';
  try {
    const { dataUrl, base64 } = await downscale(file);
    $('preview').src = dataUrl;
    $('preview').hidden = false;
    const res = await fetch('/api/read-tiles', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ image: base64, mediaType: 'image/jpeg' }),
    });
    const data = await res.json().catch(() => ({ error: `Photo reading failed (${res.status}).` }));
    if (!res.ok || data.error) throw new Error(data.error || `Photo reading failed (${res.status}).`);
    state.hand = (data.concealed || []).filter((c) => ALL_CODES.includes(c));
    state.exposed = (data.exposed || []).filter((s) => ALL_CODES.includes(s.tile));
    state.flowers = [...new Set((data.flowers || []).filter((c) => FLOWER_CODES.includes(c)))];
    status.textContent = `Found ${state.hand.length} tiles in hand${state.exposed.length ? `, ${state.exposed.length} revealed set(s)` : ''}${state.flowers.length ? `, ${state.flowers.length} flower(s)` : ''}. Please check them below.` + (data.notes ? ` Note: ${data.notes}` : '');
    showTilesCard();
    $('tilesCard').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    status.className = 'status error';
    status.textContent = err.message + ' You can enter your tiles by hand instead.';
    showTilesCard();
  } finally {
    e.target.value = '';
  }
});

// ---------- results ----------
function tileRow(codes, opts = {}) {
  const row = document.createElement('div');
  row.className = 'tile-row';
  row.append(...codes.map((c) => tileEl(c, { small: true, ...opts })));
  return row;
}
function handLayout(r) {
  const row = document.createElement('div');
  row.className = 'tile-row sets';
  const group = (codes, label) => {
    const g = document.createElement('div');
    g.className = 'set';
    if (label) g.title = label;
    g.append(...codes.map((c) => tileEl(c, { small: true })));
    row.append(g);
  };
  if (r.hand.special === 'sevenPairs') {
    for (const t of r.hand.pairs) group([indexToCode(t), indexToCode(t)]);
  } else if (r.hand.tiles) {
    group(r.hand.tiles.map(indexToCode));
  } else {
    for (const s of r.hand.sets) group(setTiles(s).map(indexToCode), s.exposed ? 'Revealed' : s.fresh ? 'Any set like this' : '');
    group([indexToCode(r.hand.pair), indexToCode(r.hand.pair)], 'Pair');
  }
  return row;
}
function recCard(r, { top = false } = {}) {
  const card = document.createElement('div');
  card.className = 'rec' + (top ? ' top' : '');
  const head = document.createElement('div');
  head.className = 'rec-head';
  const name = document.createElement('div');
  name.className = 'rec-name';
  name.textContent = r.name;
  if (top) { const b = document.createElement('span'); b.className = 'badge'; b.textContent = 'Best bet'; name.append(b); }
  if (r.meetsMinIfConcealed) { const b = document.createElement('span'); b.className = 'badge amber'; b.textContent = 'Needs self draw / concealed'; name.append(b); }
  const pts = document.createElement('div');
  pts.className = 'pts';
  pts.innerHTML = `${r.scoreBase.total} pts <span class="upto">(up to ${r.scoreMax.total})</span>`;
  head.append(name, pts);
  card.append(head);

  const away = r.need.length;
  const line1 = document.createElement('div');
  line1.className = 'line';
  line1.textContent = away === 0 ? 'You already have this hand. Declare Mahjong!' : `${away} tile${away === 1 ? '' : 's'} still needed:`;
  card.append(line1);
  if (away) card.append(tileRow(r.need, { need: true }));
  if (r.needNote) { const n = document.createElement('div'); n.className = 'line'; n.textContent = r.needNote; card.append(n); }
  if (r.discards.length) {
    const l = document.createElement('div');
    l.className = 'line';
    l.textContent = 'Tiles to let go (discard these first):';
    card.append(l, tileRow(r.discards));
  }
  const l2 = document.createElement('div');
  l2.className = 'line';
  l2.textContent = 'Target hand:';
  card.append(l2, handLayout(r));

  const det = document.createElement('details');
  const sum = document.createElement('summary');
  sum.textContent = 'How the points add up';
  const ul = document.createElement('ul');
  for (const it of r.scoreBase.items) { const li = document.createElement('li'); li.textContent = `${it.label}: +${it.pts}`; ul.append(li); }
  const extra = r.scoreMax.items.filter((i) => !r.scoreBase.items.some((b) => b.label === i.label));
  for (const it of extra) { const li = document.createElement('li'); li.textContent = `${it.label}: +${it.pts} (if it happens)`; ul.append(li); }
  const dropped = r.scoreBase.items.filter((i) => !r.scoreMax.items.some((b) => b.label === i.label));
  for (const it of dropped) { const li = document.createElement('li'); li.textContent = `${it.label} is replaced by the bonus above when concealed`; ul.append(li); }
  det.append(sum, ul);
  card.append(det);
  return card;
}

$('analyzeBtn').addEventListener('click', () => {
  const out = $('results');
  out.replaceChildren();
  if (state.hand.length === 0 && state.exposed.length === 0) {
    out.textContent = 'Add your tiles first.';
    $('resultsCard').hidden = false;
    return;
  }
  const res = analyzeHand({
    concealed: state.hand,
    exposed: state.exposed,
    flowers: state.flowers,
    seat: state.seat,
    round: state.round,
    minPoints: state.minPoints,
  });
  const ctxLine = document.createElement('p');
  ctxLine.className = 'hint';
  ctxLine.textContent = `Minimum ${res.minPoints} pts · ${WIND_NAMES[state.round]} round · ${WIND_NAMES[state.seat]} seat`;
  out.append(ctxLine);
  for (const w of [...res.warnings, ...(res.flowersNote ? [res.flowersNote] : [])]) {
    const d = document.createElement('div'); d.className = 'warn'; d.textContent = w; out.append(d);
  }
  if (res.recommendations.length) {
    res.recommendations.forEach((r, i) => out.append(recCard(r, { top: i === 0 })));
  } else {
    const p = document.createElement('div');
    p.className = 'warn';
    p.textContent = `No hand within reach meets the ${res.minPoints} point minimum on a discard win.`;
    out.append(p);
  }
  if (res.alsoIfConcealed.length) {
    const h = document.createElement('div');
    h.className = 'section-label';
    h.textContent = 'Also reaches the minimum if you self draw and keep the hand concealed:';
    out.append(h, ...res.alsoIfConcealed.map((r) => recCard(r)));
  }
  if (res.fastest && !res.recommendations.includes(res.fastest) && !res.alsoIfConcealed.includes(res.fastest)) {
    const h = document.createElement('div');
    h.className = 'section-label';
    h.textContent = 'Fastest hand (does not meet the minimum):';
    out.append(h, recCard(res.fastest));
  }
  $('resultsCard').hidden = false;
  $('resultsCard').scrollIntoView({ behavior: 'smooth' });
});

renderSettings();
