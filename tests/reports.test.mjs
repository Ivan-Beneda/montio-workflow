import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcile, replay, totals, limit } from '../src/ledger.ts';
import { claimCSV, linked, preview, journalCSV, statementCSV, byActivity } from '../src/reports.ts';
import { handle } from '../src/api.ts';

const decisions = preview([], 'approve', [4, 3]);
const payout = preview(decisions.operations, 'pay', [4, 2]);
const log = [...decisions.operations, ...payout.operations];

test('the preview matches both sides of the simulated transaction', () => {
  assert.deepEqual(
    decisions.claims.map((c) => c.status),
    ['waiting', 'waiting']
  );
  assert.deepEqual([decisions.before, decisions.total, decisions.after], [12000, 13000, 25000]);
  assert.deepEqual([payout.before, payout.total, payout.after], [25000, 21500, 3500]);
  assert.equal(handle({ ops: log }).totals.approved, payout.after);
  assert.deepEqual(
    reconcile(replay(log)).statements[1].items.map((i) => [i.claim.id, i.approvedAt]),
    [
      [4, 8],
      [2, 5],
    ]
  );
  assert.equal(preview([], 'reject', [3, 4]).after, 12000);
});

test('bulk decisions never commit a valid prefix of an invalid selection', () => {
  for (const ids of [[], [3, 3], [3, 2], [4, 999], [4, -1]]) {
    assert.throws(() => preview([], 'approve', ids), /fields|review|batch/);
  }
  assert.equal(totals(replay([])).waiting, 13000);
  const old = Array.from({ length: limit - 1 }, (_, i) => ({
    type: 'file',
    serial: 2000 + i,
    kind: 'sale',
    model: 1,
  }));
  assert.throws(() => preview(old, 'approve', [3, 4]), /limit/);
  assert.equal(old.length, limit - 1);
  assert.doesNotThrow(() => preview(old, 'approve', [4]));
  assert.throws(() => preview(log, 'pay', [3]), /minimum/);
});

test('duplicate prevention links actions and retains an earlier rejection', () => {
  const renewal = { type: 'file', serial: 1003, model: 1, kind: 'sale' };
  assert.throws(() => replay([renewal]), /duplicate/);
  const book = replay([{ type: 'reject', id: 3 }, renewal, { ...renewal, kind: 'start' }]);
  const device = linked(book, 1003);
  assert.equal(device.model, 1);
  assert.equal(device.sale.id, 5);
  assert.equal(device.start.id, 6);
  assert.equal(device.cases[0].status, 'rejected');
  assert.equal(device.cases.length, 3);
  assert.equal(linked(book, 8888).model, undefined);
});

test('reconciliation follows every event and rejects a substituted line or sum', () => {
  const book = replay(log);
  const { journal, statements, values } = reconcile(book);
  assert.deepEqual(values, totals(book));
  assert.equal(journal.length, 10);
  assert.equal(statements.length, 2);
  assert.deepEqual(
    journal.map((e) => e.after),
    [0, 5500, 0, 0, 12000, 12000, 12000, 21500, 25000, 3500]
  );
  for (const line of journal) assert.equal(line.before + line.delta, line.after);
  const changes = [
    (v) => {
      v.claims[3].amount++;
    },
    (v) => {
      v.claims[2].status = 'paid';
    },
    (v) => {
      v.payments[1].total--;
    },
    (v) => {
      v.payments[1].ids.reverse();
    },
    (v) => {
      v.events[9] = 'pay 4,4';
    },
    (v) => {
      v.events[9] = 'pay 3,2';
    },
  ];
  for (const alter of changes) {
    const changed = structuredClone(book);
    alter(changed);
    assert.throws(() => reconcile(changed), /reconcile/);
  }
});

test('CSV statements reconcile from their lines, filtered claims and journal export independently', () => {
  const book = replay(log);
  const trace = reconcile(book);
  const lines = statementCSV(trace.statements[1]).trim().split('\r\n').slice(1);
  assert.equal(lines.length, 2);
  assert.equal(
    lines.reduce((sum, line) => sum + Number(line.split(';').at(-1)), 0),
    21500
  );
  assert.match(lines[0], /^2;10;4;8;MX-1004;Aqua 8;start;9500$/);
  const journal = journalCSV(trace.journal).trim().split('\r\n');
  assert.equal(journal.length, 11);
  assert.equal(journal.at(-1), '10;pay;4|2;2;25000;-21500;3500');
  assert.equal(claimCSV(book, [4]).trim().split('\r\n').length, 2);
  assert.match(claimCSV(book, [4, 2]).trim().split('\r\n')[1], /^4;/);
  assert.deepEqual(byActivity(trace.statements), {
    count: 2,
    total: 27000,
    sale: { count: 1, total: 12000 },
    start: { count: 2, total: 15000 },
  });
});

test('the public verifier accepts only the v1 envelope and own fields', () => {
  const inheriting = Object.create({ ops: [] });
  inheriting.fake = 1;
  assert.throws(() => handle(inheriting), /format/);
  const op = Object.create({ type: 'approve' });
  Object.assign(op, { id: 3, other: 'field' });
  assert.throws(() => handle({ ops: [op] }), /fields/);
  assert.deepEqual(handle({ ops: log }), {
    totals: { waiting: 0, approved: 3500, rejected: 0, paid: 27000 },
    count: 4,
    events: 10,
  });
});
