import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeHand, scoreStandard, codeToIndex as ix } from '../public/engine.js';

const ctx = { seat: 'E', round: 'E', flowers: [] };
const P = (c, exposed = false) => ({ kind: 'pung', tile: ix(c), exposed });
const C = (c) => ({ kind: 'chow', tile: ix(c), exposed: false });

test('all one suit all pung scores 7 + 3 + no flowers', () => {
  const s = scoreStandard({ sets: [P('1s'), P('3s'), P('5s'), P('7s')], pair: ix('9s') }, ctx, { selfDraw: false, concealed: false });
  assert.equal(s.total, 7 + 3 + 1);
});

test('seat = round wind pung gives 2', () => {
  const s = scoreStandard({ sets: [P('E'), C('1m'), C('4p'), C('6s')], pair: ix('9s') }, ctx, { selfDraw: false, concealed: false });
  assert.equal(s.total, 2 + 1);
});

test('three great dragons adds 8 plus 3 dragon pungs', () => {
  const s = scoreStandard({ sets: [P('RD'), P('GD'), P('WD'), C('1m')], pair: ix('9m') }, ctx, { selfDraw: false, concealed: false });
  // one suit with honors 3 + dragons 3 + TGD 8 + no flowers 1
  assert.equal(s.total, 3 + 3 + 8 + 1);
});

test('correct flowers and complete set', () => {
  const s = scoreStandard({ sets: [C('1m'), C('4p'), C('6s'), C('2m')], pair: ix('9s') }, { seat: 'S', round: 'E', flowers: ['F1', 'F2', 'F3', 'F4', 'S2'] }, { selfDraw: true, concealed: true });
  // all chow 1 + correct F2, S2 = 2 + complete red set 1 + self draw 1 + concealed 1
  assert.equal(s.total, 1 + 2 + 1 + 1 + 1);
});

test('complete hand needs nothing', () => {
  const r = analyzeHand({ concealed: '1m 2m 3m 4p 5p 6p 7s 8s 9s RD RD RD 5m 5m'.split(' '), exposed: [], flowers: [], seat: 'E', round: 'E', minPoints: 0 });
  assert.equal(r.fastest.need.length, 0);
});

test('one-suit hand is recommended when minimum is high', () => {
  const hand = '1s 2s 3s 5s 5s 7s 8s 9s 2s 2s 4m E N'.split(' ');
  const t0 = Date.now();
  const r = analyzeHand({ concealed: hand, exposed: [], flowers: ['F3'], seat: 'S', round: 'E', minPoints: 6 });
  console.log('ms', Date.now() - t0);
  for (const x of r.recommendations) console.log(x.need.length, x.scoreBase.total, x.scoreMax.total, x.name, 'need', x.need.join(' '), 'discard', x.discards.join(' '));
  console.log('fastest', r.fastest.name, r.fastest.need, r.fastest.scoreBase.total);
  assert.ok(r.recommendations.length > 0);
  assert.ok(r.recommendations[0].name.includes('Bamboo'));
});

test('thirteen orphans detected', () => {
  const hand = '1m 9m 1p 9p 1s 9s E S W N RD GD 5m'.split(' ');
  const r = analyzeHand({ concealed: hand, exposed: [], flowers: [], seat: 'E', round: 'E', minPoints: 8 });
  assert.equal(r.recommendations[0].name, 'Thirteen Orphans');
  assert.equal(r.recommendations[0].need.length, 2);
});

test('exposed sets restrict targets', () => {
  const r = analyzeHand({ concealed: '1m 2m 3m 4p 5p 6p 7s 8s 9s 5m'.split(' '), exposed: [{ kind: 'pung', tile: 'RD' }], flowers: [], seat: 'E', round: 'E', minPoints: 0 });
  assert.ok(r.fastest.hand.sets.some((s) => s.exposed));
  assert.ok(!r.recommendations.some((x) => x.type === 'sevenPairs'));
});

test('worst-case random hands run fast', () => {
  const codes = [];
  for (const s of 'mps') for (let i = 1; i <= 9; i++) codes.push(i + s);
  codes.push('E','S','W','N','RD','GD','WD');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let worst = 0;
  for (let k = 0; k < 30; k++) {
    const pool = codes.flatMap((c) => [c, c, c, c]);
    const hand = [];
    for (let i = 0; i < 14; i++) hand.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    const t0 = Date.now();
    analyzeHand({ concealed: hand, exposed: [], flowers: [], seat: 'W', round: 'S', minPoints: 3 });
    worst = Math.max(worst, Date.now() - t0);
  }
  console.log('worst ms', worst);
  assert.ok(worst < 3000);
});
