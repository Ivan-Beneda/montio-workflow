import test from 'node:test';
import assert from 'node:assert/strict';
import { replay, totals, csv, limit } from '../src/ledger.ts';
import { handle } from '../src/api.ts';
const entry = { type: 'file', serial: 1200, model: 1, kind: 'sale' },
  accept = { type: 'approve', id: 5 };
test('starting balances are examples in cents', () => {
  assert.deepEqual(totals(replay([])), {
    waiting: 13000,
    approved: 12000,
    paid: 5500,
    rejected: 0,
  });
});
test('a submission cannot inject a rate or bank details', () => {
  for (const bad of [
    { amount: 1 },
    { model: 20 },
    { serial: '0001' },
    { kind: 'other' },
    { kind: 'constructor' },
    { unexpected: true },
  ])
    assert.throws(() => replay([{ ...entry, ...bad }]), /fields/);
});
test('no double reward across retries, corrected rejections are allowed', () => {
  assert.throws(() => replay([entry, entry]), /duplicate/);
  assert.equal(replay([entry, { type: 'reject', id: 5 }, entry]).claims[5].status, 'waiting');
  assert.throws(() => replay([entry, { ...entry, kind: 'start', model: 2 }]), /model/);
});
test('sale and commissioning can describe one device', () =>
  assert.equal(replay([entry, { ...entry, kind: 'start' }]).claims.length, 6));
test('a decision is final and a batch is atomic', () => {
  assert.throws(() => replay([entry, accept, accept]), /review/);
  for (const ids of [[5], [2, 2], [2, 100], [2, 1], [2, 3], []])
    assert.throws(() => replay([entry, accept, { type: 'pay', ids }]), /batch|minimum/);
  const ops = [entry, accept, { type: 'pay', ids: [2, 5] }];
  assert.equal(handle({ ops }).totals.paid, 21000);
  assert.throws(() => replay([...ops, { type: 'pay', ids: [2] }]), /batch/);
});
test('replays are independent and history is bounded', () => {
  const first = replay([entry]);
  first.claims[0].status = 'waiting';
  assert.equal(replay([entry]).claims[0].status, 'paid');
  assert.throws(() => handle({ ops: new Array(limit + 1).fill(entry) }), /limit/);
  assert.throws(() => handle({ ops: [], totals: {} }), /format/);
});
test('export contains every case exactly once', () =>
  assert.equal(
    csv(replay([entry]))
      .trim()
      .split('\r\n').length,
    6
  ));
