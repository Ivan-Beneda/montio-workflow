import { products, reconcile, replay, totals } from './ledger.ts';
import type { Book, Claim, JournalEntry, Kind, Operation, Statement } from './ledger.ts';

export type Action = 'approve' | 'reject' | 'pay';
export type Preview = {
  action: Action;
  operations: Operation[];
  claims: Claim[];
  total: number;
  before: number;
  after: number;
};

// Run the exact list that the confirmation dialog will append. No partial
// decisions may escape if an item is stale or the operation limit is reached.
export function preview(log: Operation[], action: Action, ids: number[]): Preview {
  if (!ids.length || new Set(ids).size !== ids.length) throw Error('batch');
  const current = replay(log);
  const operations: Operation[] =
    action === 'pay' ? [{ type: action, ids: [...ids] }] : ids.map((id) => ({ type: action, id }));
  const next = replay([...log, ...operations]);
  const claims = ids.map((id) => current.claims[id - 1]);
  return {
    action,
    operations,
    claims,
    total: claims.reduce((sum, c) => sum + c.amount, 0),
    before: totals(current).approved,
    after: reconcile(next).values.approved,
  };
}

export function linked(book: Book, serial: number) {
  const cases = book.claims.filter((c) => c.serial === serial);
  const latest = (kind: Kind) => cases.findLast((c) => c.kind === kind);
  return { cases, model: cases[0]?.model, sale: latest('sale'), start: latest('start') };
}

export function claimCSV(book: Book, ids: number[]) {
  const selected = [...new Set(ids)];
  return [
    'id;serial;product;action;status;euro_cents',
    ...selected
      .map((id) => book.claims[id - 1])
      .map((c) =>
        [c.id, 'MX-' + c.serial, products[c.model].name, c.kind, c.status, c.amount].join(';')
      ),
    '',
  ].join('\r\n');
}

// A search matches a payment as a whole. Never silently omit other lines
// from that payment when the search term happens to be one device ID.
export function byActivity(statements: Statement[]) {
  const result = {
    count: statements.length,
    total: 0,
    sale: { count: 0, total: 0 },
    start: { count: 0, total: 0 },
  };
  for (const statement of statements) {
    for (const { claim } of statement.items) {
      result[claim.kind].count++;
      result[claim.kind].total += claim.amount;
      result.total += claim.amount;
    }
  }
  return result;
}

export function statementCSV(statement: Statement) {
  return [
    'payout;settled_event;claim;approved_event;device;model;activity;euro_cents',
    ...statement.items.map(({ claim, approvedAt }) =>
      [
        statement.payout,
        statement.event,
        claim.id,
        approvedAt,
        'MX-' + claim.serial,
        products[claim.model].name,
        claim.kind,
        claim.amount,
      ].join(';')
    ),
    '',
  ].join('\r\n');
}

export function journalCSV(journal: JournalEntry[]) {
  return [
    'event;activity;claims;payout;before_cents;change_cents;after_cents',
    ...journal.map((event) =>
      [
        event.number,
        event.action,
        event.ids.join('|'),
        event.payout || '',
        event.before,
        event.delta,
        event.after,
      ].join(';')
    ),
    '',
  ].join('\r\n');
}
