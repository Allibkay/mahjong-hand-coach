// Hong Kong mahjong hand advisor engine.
// Rules follow "How to Play Hong Kong Mahjong" (The Mahj, 2nd ed.), p.10-12 scoring.
// Pure ES module: used by the browser app and by the Node tests.

// ---------- Tiles ----------
// Index 0-8 characters (m), 9-17 coins (p), 18-26 bamboo (s),
// 27-30 winds E S W N, 31-33 dragons Red Green White.
export const SUIT_KEYS = ['m', 'p', 's'];
export const SUIT_NAMES = { m: 'Characters', p: 'Coins', s: 'Bamboo' };
export const WINDS = ['E', 'S', 'W', 'N'];
export const WIND_NAMES = { E: 'East', S: 'South', W: 'West', N: 'North' };
export const DRAGONS = ['RD', 'GD', 'WD'];
export const DRAGON_NAMES = { RD: 'Red Dragon', GD: 'Green Dragon', WD: 'White Dragon' };
export const FLOWER_CODES = ['F1', 'F2', 'F3', 'F4', 'S1', 'S2', 'S3', 'S4'];

export const ALL_CODES = [];
for (const s of SUIT_KEYS) for (let r = 1; r <= 9; r++) ALL_CODES.push(`${r}${s}`);
ALL_CODES.push(...WINDS, ...DRAGONS);

export function codeToIndex(code) {
  const i = ALL_CODES.indexOf(code);
  if (i < 0) throw new Error(`Unknown tile code: ${code}`);
  return i;
}
export const indexToCode = (i) => ALL_CODES[i];
export const isSuited = (t) => t < 27;
export const suitOf = (t) => (t < 27 ? Math.floor(t / 9) : -1);
export const rankOf = (t) => (t < 27 ? (t % 9) + 1 : 0);
export const isWind = (t) => t >= 27 && t <= 30;
export const isDragon = (t) => t >= 31;
export const isHonor = (t) => t >= 27;
export const isTerminal = (t) => t < 27 && (t % 9 === 0 || t % 9 === 8);

export function tileName(code) {
  if (WIND_NAMES[code]) return `${WIND_NAMES[code]} Wind`;
  if (DRAGON_NAMES[code]) return DRAGON_NAMES[code];
  if (/^F[1-4]$/.test(code)) return `Red flower ${code[1]}`;
  if (/^S[1-4]$/.test(code)) return `Blue flower ${code[1]}`;
  return `${code[0]} ${SUIT_NAMES[code[1]]}`;
}

const windIndex = (w) => 27 + WINDS.indexOf(w);
const seatNumber = (w) => WINDS.indexOf(w) + 1; // East=1 ... North=4

// ---------- Scoring ----------
// hand: { sets: [{kind:'pung'|'kong'|'chow', tile, exposed}], pair, pairs?, special? }
// ctx:  { seat:'E', round:'E', flowers:['F1',...] }
// win:  { selfDraw:bool, concealed:bool }
export function flowerItems(flowers, seat) {
  const items = [];
  if (!flowers || flowers.length === 0) {
    items.push({ label: 'No flowers', pts: 1 });
    return items;
  }
  const n = String(seatNumber(seat));
  const correct = flowers.filter((f) => f[1] === n);
  for (const f of correct) items.push({ label: `Correct flower (${tileName(f)})`, pts: 1 });
  for (const set of ['F', 'S']) {
    if ([1, 2, 3, 4].every((k) => flowers.includes(`${set}${k}`))) {
      items.push({ label: `Complete ${set === 'F' ? 'red' : 'blue'} flower set`, pts: 1 });
    }
  }
  return items;
}

function suitItems(tiles, { allowPure = true } = {}) {
  const suits = new Set(tiles.filter(isSuited).map(suitOf));
  const honors = tiles.some(isHonor);
  if (suits.size === 1) {
    const name = SUIT_NAMES[SUIT_KEYS[[...suits][0]]];
    if (honors) return [{ label: `One suit with honors (${name})`, pts: 3, pattern: true }];
    if (allowPure) return [{ label: `All one suit (${name})`, pts: 7, pattern: true }];
  }
  return [];
}

function howWonItems(win, { allowConcealed = true } = {}) {
  const items = [];
  if (win.selfDraw) items.push({ label: 'Self draw', pts: 1 });
  if (win.concealed && allowConcealed) items.push({ label: 'Concealed hand (no claimed sets; still counts if you win on a discard)', pts: 1 });
  return items;
}

const sum = (items) => items.reduce((a, b) => a + b.pts, 0);

export function scoreStandard(hand, ctx, win) {
  const { sets, pair } = hand;
  const tiles = [...sets.flatMap(setTiles), pair, pair];
  const pungs = sets.filter((s) => s.kind !== 'chow');
  const chows = sets.filter((s) => s.kind === 'chow');
  const kongs = sets.filter((s) => s.kind === 'kong');
  const windPungs = pungs.filter((s) => isWind(s.tile));
  const dragonPungs = pungs.filter((s) => isDragon(s.tile));

  const allHonors = tiles.every(isHonor);
  const allTerminals = tiles.every(isTerminal);
  const greatWinds = windPungs.length === 4;
  const minorWinds = windPungs.length === 3 && isWind(pair);
  const threeDragons = dragonPungs.length === 3;
  const minorDragons = dragonPungs.length === 2 && isDragon(pair);
  const fourKong = kongs.length === 4;
  const allPung = pungs.length === 4;
  const concealedPungs = allPung && win.concealed && sets.every((s) => !s.exposed);

  const items = [];
  // Suits
  if (!allHonors) items.push(...suitItems(tiles));
  // Sets
  if (allPung && !(allHonors || allTerminals || greatWinds || concealedPungs || fourKong)) {
    items.push({ label: 'All Pung', pts: 3, pattern: true });
  }
  if (chows.length === 4) items.push({ label: 'All Chow', pts: 1, pattern: true });
  // Winds
  if (!greatWinds && !minorWinds) {
    const rw = windIndex(ctx.round);
    const sw = windIndex(ctx.seat);
    if (pungs.some((s) => s.tile === rw)) items.push({ label: `Round wind Pung (${WIND_NAMES[ctx.round]})`, pts: 1 });
    if (pungs.some((s) => s.tile === sw)) items.push({ label: `Seat wind Pung (${WIND_NAMES[ctx.seat]})`, pts: 1 });
  }
  // Dragons
  for (const d of dragonPungs) items.push({ label: `${DRAGON_NAMES[indexToCode(d.tile)]} Pung`, pts: 1 });
  // Special hands
  if (minorDragons) items.push({ label: 'Minor Dragons', pts: 5, pattern: true, special: true });
  if (threeDragons) items.push({ label: 'Three Great Dragons', pts: 8, pattern: true, special: true });
  if (minorWinds) items.push({ label: 'Minor Winds', pts: 6, pattern: true, special: true });
  if (greatWinds) items.push({ label: 'Four Great Winds', pts: 13, pattern: true, special: true });
  if (allHonors) items.push({ label: 'All Honors', pts: 10, pattern: true, special: true });
  if (allTerminals) items.push({ label: 'All Ones and Nines', pts: 10, pattern: true, special: true });
  if (concealedPungs) items.push({ label: 'All Concealed Pung', pts: 10, pattern: true, special: true });
  if (fourKong) items.push({ label: 'Four Kong', pts: 13, pattern: true, special: true });
  // Flowers + how won
  items.push(...flowerItems(ctx.flowers, ctx.seat));
  items.push(...howWonItems(win, { allowConcealed: !concealedPungs }));
  return { total: sum(items), items };
}

export function scoreSevenPairs(pairs, ctx, win) {
  const tiles = pairs.flatMap((t) => [t, t]);
  const items = [];
  if (tiles.every(isHonor)) items.push({ label: 'All Honors', pts: 10, pattern: true, special: true });
  else items.push(...suitItems(tiles));
  items.push({ label: 'Seven Pairs', pts: 4, pattern: true, special: true });
  items.push(...flowerItems(ctx.flowers, ctx.seat));
  items.push(...howWonItems(win, { allowConcealed: false }));
  return { total: sum(items), items };
}

export function scoreFlatSpecial(label, pts, ctx, win) {
  const items = [{ label, pts, pattern: true, special: true }];
  items.push(...flowerItems(ctx.flowers, ctx.seat));
  items.push(...howWonItems(win, { allowConcealed: false }));
  return { total: sum(items), items };
}

export function setTiles(s) {
  if (s.kind === 'chow') return [s.tile, s.tile + 1, s.tile + 2];
  if (s.kind === 'kong') return [s.tile, s.tile, s.tile, s.tile];
  return [s.tile, s.tile, s.tile];
}

// ---------- Search for standard hands ----------
// Value of a pung of tile t, for choosing which sets to build.
function pungValue(t, ctx) {
  let v = 0;
  if (isDragon(t)) v += 1;
  if (t === windIndex(ctx.round)) v += 1;
  if (t === windIndex(ctx.seat)) v += 1;
  return v;
}

function chowStartsFor(t) {
  // chow starting tiles that contain t
  if (!isSuited(t)) return [];
  const r = rankOf(t);
  const out = [];
  for (let start = r - 2; start <= r; start++) if (start >= 1 && start <= 7) out.push(t - (r - start));
  return out;
}

/**
 * Find the closest complete standard hand under a target's constraints.
 * counts: 34-array of concealed tiles. exposed: [{kind,tile}].
 * cfg: { allowed(t), pungOK, chowOK, requiredPungs:[t], fixedPair:t|null }
 */
export function searchStandard(counts, exposed, ctx, cfg) {
  for (const s of exposed) {
    if (!setTiles(s).every(cfg.allowed)) return null;
    if (s.kind === 'chow' && !cfg.chowOK) return null;
    if (s.kind !== 'chow' && !cfg.pungOK) return null;
  }
  const c = counts.slice();
  const forcedSets = [];
  let forcedNeed = [];
  for (const t of cfg.requiredPungs || []) {
    if (exposed.some((s) => s.kind !== 'chow' && s.tile === t)) continue;
    const take = Math.min(c[t], 3);
    c[t] -= take;
    forcedSets.push({ kind: 'pung', tile: t, exposed: false });
    for (let k = take; k < 3; k++) forcedNeed.push(t);
  }
  let fixedPair = null;
  if (cfg.fixedPair != null) {
    const t = cfg.fixedPair;
    const take = Math.min(c[t], 2);
    c[t] -= take;
    fixedPair = t;
    for (let k = take; k < 2; k++) forcedNeed.push(t);
  }
  const setsNeeded = 4 - exposed.length - forcedSets.length;
  if (setsNeeded < 0) return null;

  // Tiles outside the target are discards straight away.
  const discards = [];
  for (let t = 0; t < 34; t++) {
    if (c[t] > 0 && !cfg.allowed(t)) {
      for (let k = 0; k < c[t]; k++) discards.push(t);
      c[t] = 0;
    }
  }

  let best = null;
  const melds = [];
  const partials = []; // {tiles:[a,b], need:t, kind}
  const singles = [];
  let pair = null;
  let budget = 200000; // safety cap on explored states

  const finish = () => {
    const cand = completeState(melds, partials, singles, pair, fixedPair, setsNeeded, ctx, cfg, c);
    if (!cand) return;
    cand.need.push(...forcedNeed);
    cand.sets = [...exposed.map((s) => ({ ...s, exposed: true })), ...forcedSets, ...cand.sets];
    cand.discards.push(...discards);
    if (!isFeasible(cand, counts, exposed)) return;
    cand.score = scoreStandard({ sets: cand.sets, pair: cand.pair }, ctx, { selfDraw: false, concealed: false });
    if (!best || cand.need.length < best.need.length ||
        (cand.need.length === best.need.length && cand.score.total > best.score.total)) {
      best = cand;
    }
  };

  const dfs = (i) => {
    if (--budget < 0) return;
    while (i < 34 && c[i] === 0) i++;
    if (i >= 34) { finish(); return; }
    const used = melds.length + partials.length;
    if (cfg.pungOK && c[i] >= 3 && used < setsNeeded) {
      c[i] -= 3; melds.push({ kind: 'pung', tile: i, exposed: false });
      dfs(i); melds.pop(); c[i] += 3;
    }
    const chowable = cfg.chowOK && isSuited(i) && rankOf(i) <= 7;
    if (chowable && c[i + 1] > 0 && c[i + 2] > 0 && used < setsNeeded) {
      c[i]--; c[i + 1]--; c[i + 2]--; melds.push({ kind: 'chow', tile: i, exposed: false });
      dfs(i); melds.pop(); c[i]++; c[i + 1]++; c[i + 2]++;
    }
    if (c[i] >= 2 && pair === null && fixedPair === null) {
      c[i] -= 2; pair = i; dfs(i); pair = null; c[i] += 2;
    }
    if (c[i] >= 2 && cfg.pungOK && used < setsNeeded) {
      c[i] -= 2; partials.push({ tiles: [i, i], need: i, kind: 'pung', tile: i });
      dfs(i); partials.pop(); c[i] += 2;
    }
    if (cfg.chowOK && isSuited(i) && used < setsNeeded) {
      const r = rankOf(i);
      if (r <= 8 && c[i + 1] > 0) {
        // two-sided or edge wait: pick the side that exists
        const start = r <= 7 ? i : i - 1;
        const need = r <= 7 ? i + 2 : i - 1;
        c[i]--; c[i + 1]--; partials.push({ tiles: [i, i + 1], need, kind: 'chow', tile: start });
        dfs(i); partials.pop(); c[i]++; c[i + 1]++;
      }
      if (r <= 7 && c[i + 2] > 0) {
        c[i]--; c[i + 2]--; partials.push({ tiles: [i, i + 2], need: i + 1, kind: 'chow', tile: i });
        dfs(i); partials.pop(); c[i]++; c[i + 2]++;
      }
    }
    c[i]--; singles.push(i); dfs(i); singles.pop(); c[i]++;
  };
  dfs(0);
  return best;
}

function isFeasible(cand, counts, exposed) {
  const total = new Array(34).fill(0);
  for (const s of cand.sets) for (const t of setTiles(s)) total[t]++;
  total[cand.pair] += 2;
  return total.every((n) => n <= 4);
}

// Turn a partial decomposition into one concrete winning hand.
function completeState(melds, partials, singles, pair, fixedPair, setsNeeded, ctx, cfg) {
  const sets = melds.map((m) => ({ ...m }));
  const need = [];
  const discards = [];
  for (const p of partials) {
    sets.push({ kind: p.kind, tile: p.tile, exposed: false });
    need.push(p.need);
  }
  let missing = setsNeeded - melds.length - partials.length;
  const pool = singles.slice();

  // choose the pair
  let finalPair = fixedPair;
  if (finalPair === null) finalPair = pair;
  const takeFromPool = (pred) => {
    let bestIdx = -1;
    for (let k = 0; k < pool.length; k++) {
      if (!pred(pool[k])) continue;
      if (bestIdx < 0 || pungValue(pool[k], ctx) > pungValue(pool[bestIdx], ctx)) bestIdx = k;
    }
    if (bestIdx < 0) return null;
    return pool.splice(bestIdx, 1)[0];
  };

  // build missing sets from leftover singles first
  while (missing > 0) {
    let t = null;
    if (cfg.pungOK) t = takeFromPool(() => true);
    else if (cfg.chowOK) t = takeFromPool((x) => isSuited(x));
    if (t !== null) {
      if (cfg.pungOK && (!cfg.chowOK || pungValue(t, ctx) > 0 || !isSuited(t))) {
        sets.push({ kind: 'pung', tile: t, exposed: false });
        need.push(t, t);
      } else {
        const r = rankOf(t);
        const start = r <= 7 ? t : t - (r - 7);
        sets.push({ kind: 'chow', tile: start, exposed: false });
        for (let x = start; x < start + 3; x++) if (x !== t) need.push(x);
      }
    } else {
      const fresh = freshSet(cfg, ctx, sets);
      if (!fresh) return null;
      sets.push(fresh);
      need.push(...setTiles(fresh));
      fresh.fresh = true;
    }
    missing--;
  }
  if (finalPair === null) {
    const t = takeFromPool(() => true);
    if (t !== null) { finalPair = t; need.push(t); }
    else {
      finalPair = freshPairTile(cfg, sets);
      if (finalPair === null) return null;
      need.push(finalPair, finalPair);
    }
  }
  discards.push(...pool);
  return { sets, pair: finalPair, need, discards };
}

function freshSet(cfg, ctx, sets) {
  const usedTiles = new Set(sets.map((s) => s.tile));
  if (cfg.pungOK) {
    const order = [...Array(34).keys()].filter((t) => cfg.allowed(t) && !usedTiles.has(t))
      .sort((a, b) => pungValue(b, ctx) - pungValue(a, ctx));
    if (order.length) return { kind: 'pung', tile: order[0], exposed: false };
  }
  if (cfg.chowOK) {
    for (const start of [3, 2, 4, 1, 5, 0, 6]) for (let s = 0; s < 3; s++) {
      const t = s * 9 + start;
      if ([t, t + 1, t + 2].every(cfg.allowed)) return { kind: 'chow', tile: t, exposed: false };
    }
  }
  return null;
}

function freshPairTile(cfg, sets) {
  const usedTiles = new Set(sets.map((s) => s.tile));
  for (let t = 0; t < 34; t++) if (cfg.allowed(t) && !usedTiles.has(t)) return t;
  return null;
}

// ---------- Targets ----------
function suitModes() {
  const modes = [{ key: 'any', label: '', allowed: () => true }];
  SUIT_KEYS.forEach((sk, si) => {
    modes.push({ key: `half-${sk}`, allowed: (t) => isHonor(t) || suitOf(t) === si });
    modes.push({ key: `pure-${sk}`, allowed: (t) => suitOf(t) === si });
  });
  modes.push({ key: 'honors', allowed: isHonor });
  modes.push({ key: 'terminals', allowed: isTerminal });
  return modes;
}

function handSignature(h) {
  const sets = h.sets.map((s) => `${s.kind}${s.tile}`).sort().join(',');
  return `${sets}|${h.pair}|${(h.pairs || []).join(',')}|${h.special || ''}`;
}

/**
 * Main entry.
 * input: { concealed:[codes], exposed:[{kind,tile:code}], flowers:[codes], seat, round, minPoints }
 */
export function analyzeHand(input) {
  const ctx = { seat: input.seat, round: input.round, flowers: input.flowers || [] };
  const counts = new Array(34).fill(0);
  for (const code of input.concealed) counts[codeToIndex(code)]++;
  const exposed = (input.exposed || []).map((s) => ({ kind: s.kind, tile: codeToIndex(s.tile), exposed: true }));
  const handTiles = input.concealed.length;
  const expectedConcealed = 13 - exposed.length * 3;
  const warnings = [];
  if (handTiles !== expectedConcealed && handTiles !== expectedConcealed + 1) {
    warnings.push(`You have ${handTiles} tiles in hand plus ${exposed.length} revealed set(s). A normal hand has ${expectedConcealed} or ${expectedConcealed + 1} tiles in hand, so check the tiles before trusting the advice.`);
  }
  for (let t = 0; t < 34; t++) {
    const exposedCount = exposed.reduce((n, s) => n + setTiles(s).filter((x) => x === t).length, 0);
    if (counts[t] + exposedCount > 4) warnings.push(`There are more than 4 ${tileName(indexToCode(t))} tiles. Please check the tiles.`);
  }

  const results = [];
  const add = (r) => { if (r) results.push(r); };

  // Standard 4 sets + pair targets
  const setModes = [
    { key: 'mixed', pungOK: true, chowOK: true },
    { key: 'pung', pungOK: true, chowOK: false },
    { key: 'chow', pungOK: false, chowOK: true },
  ];
  for (const sm of suitModes()) for (const st of setModes) {
    if ((sm.key === 'honors' || sm.key === 'terminals') && st.chowOK) continue;
    const cfg = { allowed: sm.allowed, pungOK: st.pungOK, chowOK: st.chowOK };
    add(packStandard(searchStandard(counts, exposed, ctx, cfg), ctx, exposed));
  }
  // Dragon and wind specials
  const D = [31, 32, 33];
  const W = [27, 28, 29, 30];
  add(packStandard(searchStandard(counts, exposed, ctx, { allowed: () => true, pungOK: true, chowOK: true, requiredPungs: D }), ctx, exposed));
  for (const p of D) {
    add(packStandard(searchStandard(counts, exposed, ctx, { allowed: () => true, pungOK: true, chowOK: true, requiredPungs: D.filter((d) => d !== p), fixedPair: p }), ctx, exposed));
  }
  add(packStandard(searchStandard(counts, exposed, ctx, { allowed: () => true, pungOK: true, chowOK: true, requiredPungs: W }), ctx, exposed));
  for (const p of W) {
    add(packStandard(searchStandard(counts, exposed, ctx, { allowed: () => true, pungOK: true, chowOK: true, requiredPungs: W.filter((w) => w !== p), fixedPair: p }), ctx, exposed));
  }
  // Valuable pungs of seat/round wind and dragons inside a mixed hand
  for (const t of new Set([windIndex(ctx.seat), windIndex(ctx.round), ...D])) {
    add(packStandard(searchStandard(counts, exposed, ctx, { allowed: () => true, pungOK: true, chowOK: true, requiredPungs: [t] }), ctx, exposed));
  }

  // Concealed-only special hands
  if (exposed.length === 0) {
    for (const sm of suitModes()) add(sevenPairs(counts, ctx, sm.allowed));
    add(thirteenOrphans(counts, ctx));
    for (let s = 0; s < 3; s++) add(nineGates(counts, ctx, s));
  }

  // Dedupe and rank
  const seen = new Map();
  for (const r of results) {
    const sig = handSignature(r.hand);
    const prev = seen.get(sig);
    if (!prev || r.need.length < prev.need.length) seen.set(sig, r);
  }
  const min = Number(input.minPoints) || 0;
  const all = [...seen.values()].map((r) => ({
    ...r,
    meetsMin: r.scoreBase.total >= min,
    meetsMinIfConcealed: r.scoreBase.total < min && r.scoreMax.total >= min,
  }));
  const rank = (a, b) => a.need.length - b.need.length || b.scoreBase.total - a.scoreBase.total || b.scoreMax.total - a.scoreMax.total;
  const qualifying = all.filter((r) => r.meetsMin).sort(rank);
  const withBonus = all.filter((r) => r.meetsMinIfConcealed).sort(rank);
  const fastest = all.slice().sort(rank)[0] || null;

  // Keep the best few, but drop dominated ones (slower AND not higher scoring)
  const pick = (list, n) => {
    const out = [];
    for (const r of list) {
      if (out.some((o) => o.need.length <= r.need.length && o.scoreBase.total >= r.scoreBase.total && o.name === r.name)) continue;
      if (out.some((o) => o.need.length <= r.need.length && o.scoreBase.total >= r.scoreBase.total && o.scoreMax.total >= r.scoreMax.total)) continue;
      out.push(r);
      if (out.length >= n) break;
    }
    return out;
  };

  const flowersNote = sevenFlowersNote(ctx.flowers);
  return {
    warnings,
    flowersNote,
    recommendations: pick(qualifying, 5),
    alsoIfConcealed: pick(withBonus, 3),
    fastest,
    minPoints: min,
  };
}

function packStandard(best, ctx, exposed) {
  if (!best) return null;
  const hand = { sets: best.sets, pair: best.pair };
  const canConceal = exposed.length === 0;
  const scoreBase = scoreStandard(hand, ctx, { selfDraw: false, concealed: false });
  const scoreMax = scoreStandard(hand, ctx, { selfDraw: true, concealed: canConceal });
  return {
    type: 'standard',
    name: handName(scoreBase, scoreMax),
    hand,
    need: best.need.map(indexToCode),
    discards: best.discards.map(indexToCode),
    scoreBase,
    scoreMax,
  };
}

function handName(scoreBase, scoreMax) {
  const pats = scoreBase.items.filter((i) => i.pattern).map((i) => i.label);
  const extras = scoreBase.items.filter((i) => /Pung/.test(i.label) && !i.pattern)
    .map((i) => i.label.replace(/^(Round|Seat) wind Pung \((\w+)\)$/, '$2 Wind Pung ($1 wind)'));
  const base = pats.length ? pats.join(' + ') : 'Mixed hand';
  const shown = extras.filter((e) => !(/Dragon/.test(e) && /Dragons/.test(base)) && !(/Wind/.test(e) && /Winds/.test(base)));
  return shown.length ? `${base} with ${shown.join(', ')}` : base;
}

function sevenPairs(counts, ctx, allowed) {
  const pairs = [];
  const singles = [];
  const discards = [];
  for (let t = 0; t < 34; t++) {
    const n = counts[t];
    if (!n) continue;
    if (!allowed(t)) { for (let k = 0; k < n; k++) discards.push(t); continue; }
    if (n >= 2 && pairs.length < 7) {
      pairs.push(t);
      for (let k = 2; k < n; k++) discards.push(t);
    } else for (let k = 0; k < n; k++) singles.push(t);
  }
  const need = [];
  singles.sort((a, b) => pungValue(b, ctx) - pungValue(a, ctx));
  while (pairs.length < 7 && singles.length) { const t = singles.shift(); pairs.push(t); need.push(t); }
  for (let t = 0; t < 34 && pairs.length < 7; t++) {
    if (allowed(t) && !pairs.includes(t) && counts[t] === 0) { pairs.push(t); need.push(t, t); }
  }
  if (pairs.length < 7) return null;
  discards.push(...singles);
  pairs.sort((a, b) => a - b);
  const scoreBase = scoreSevenPairs(pairs, ctx, { selfDraw: false, concealed: true });
  const scoreMax = scoreSevenPairs(pairs, ctx, { selfDraw: true, concealed: true });
  return {
    type: 'sevenPairs',
    name: handName(scoreBase, scoreMax),
    hand: { sets: [], pairs, special: 'sevenPairs' },
    need: need.map(indexToCode),
    discards: discards.map(indexToCode),
    scoreBase,
    scoreMax,
  };
}

const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
function thirteenOrphans(counts, ctx) {
  const need = [];
  const discards = [];
  let dup = null;
  for (const t of ORPHANS) {
    if (counts[t] === 0) need.push(t);
    if (counts[t] >= 2 && dup === null) dup = t;
  }
  for (let t = 0; t < 34; t++) {
    const keep = ORPHANS.includes(t) ? (t === dup ? 2 : Math.min(1, counts[t])) : 0;
    for (let k = keep; k < counts[t]; k++) discards.push(t);
  }
  if (dup === null) need.push(need.length ? need[0] : 31); // any orphan as the 14th tile
  const scoreBase = scoreFlatSpecial('Thirteen Orphans', 13, ctx, { selfDraw: false });
  const scoreMax = scoreFlatSpecial('Thirteen Orphans', 13, ctx, { selfDraw: true });
  return {
    type: 'thirteenOrphans',
    name: 'Thirteen Orphans',
    hand: { sets: [], special: 'thirteenOrphans', pairs: [], tiles: [...ORPHANS, dup ?? need[need.length - 1]] },
    need: need.map(indexToCode),
    discards: discards.map(indexToCode),
    needNote: dup === null ? 'The last needed tile can be any 1, 9, wind or dragon.' : null,
    scoreBase,
    scoreMax,
  };
}

const NINE_GATES = [3, 1, 1, 1, 1, 1, 1, 1, 3];
function nineGates(counts, ctx, s) {
  const need = [];
  const discards = [];
  let extra = false;
  for (let t = 0; t < 34; t++) {
    if (suitOf(t) !== s) { for (let k = 0; k < counts[t]; k++) discards.push(t); continue; }
    const req = NINE_GATES[rankOf(t) - 1];
    for (let k = counts[t]; k < req; k++) need.push(t);
    let over = counts[t] - req;
    if (over > 0 && !extra) { extra = true; over--; }
    for (let k = 0; k < over; k++) discards.push(t);
  }
  if (need.length > 6) return null; // not realistic, skip
  if (!extra) need.push(s * 9 + 4);
  const scoreBase = scoreFlatSpecial('Nine Gates', 13, ctx, { selfDraw: false });
  const scoreMax = scoreFlatSpecial('Nine Gates', 13, ctx, { selfDraw: true });
  const tiles = [];
  NINE_GATES.forEach((n, r) => { for (let k = 0; k < n; k++) tiles.push(s * 9 + r); });
  return {
    type: 'nineGates',
    name: `Nine Gates (${SUIT_NAMES[SUIT_KEYS[s]]})`,
    hand: { sets: [], special: 'nineGates', pairs: [], tiles },
    need: need.map(indexToCode),
    discards: discards.map(indexToCode),
    needNote: extra ? null : `The 14th tile can be any ${SUIT_NAMES[SUIT_KEYS[s]]} tile 1 to 9.`,
    scoreBase,
    scoreMax,
  };
}

function sevenFlowersNote(flowers) {
  const n = (flowers || []).length;
  if (n >= 7) return 'You hold 7 or more flowers: that is Seven Flowers, an instant win (3 points, or 8 if the 8th flower is your replacement draw).';
  if (n >= 5) return `You hold ${n} flowers. Reaching 7 flowers is an instant win (Seven Flowers, 3 points).`;
  return null;
}
