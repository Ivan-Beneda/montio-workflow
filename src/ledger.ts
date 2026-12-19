/** Public sandbox. All IDs are numeric examples and every value is in euro cents. */
export const products = [
  { name: 'Aqua 8', sale: 12000, start: 9500 },
  { name: 'Condens 24', sale: 3500, start: 5500 },
  { name: 'Aqua 12', sale: 14500, start: 11000 },
  { name: 'Terra 16', sale: 18000, start: 15000 },
] as const;
export type Kind = 'sale' | 'start';
export type Stage = 'waiting' | 'approved' | 'rejected' | 'paid';
export type Claim = {
  id: number;
  serial: number;
  model: number;
  kind: Kind;
  amount: number;
  status: Stage;
};
export type Operation =
  | { type: 'file'; serial: number; model: number; kind: Kind }
  | { type: 'approve' | 'reject'; id: number }
  | { type: 'pay'; ids: number[] };
export type Book = {
  claims: Claim[];
  payments: { ids: number[]; total: number }[];
  events: string[];
};
export const minimum = 5000;
export const limit = 160;
function requireThat(value: unknown, code: string): asserts value {
  if (!value) throw new Error(code);
}
function fields(value: object, ...names: string[]) {
  return (
    Object.keys(value).length === names.length && names.every((key) => Object.hasOwn(value, key))
  );
}
function integer(v: number, lo: number, hi: number) {
  return Number.isSafeInteger(v) && v >= lo && v <= hi;
}
const seed: Operation[] = [
  { type: 'file', serial: 1001, kind: 'start', model: 1 },
  { type: 'approve', id: 1 },
  { type: 'pay', ids: [1] },
  { type: 'file', serial: 1002, kind: 'sale', model: 0 },
  { type: 'approve', id: 2 },
  { type: 'file', serial: 1003, kind: 'sale', model: 1 },
  { type: 'file', serial: 1004, kind: 'start', model: 0 },
];
export function totals(book: Book) {
  const values: Record<Stage, number> = { waiting: 0, approved: 0, rejected: 0, paid: 0 };
  for (const c of book.claims) values[c.status] += c.amount;
  return values;
}
/** Recompute the entire book, including rates, rather than accepting client balances. */
export function replay(ops: Operation[]): Book {
  requireThat(Array.isArray(ops) && ops.length <= limit, 'limit');
  const book: Book = { claims: [], payments: [], events: [] };
  for (const op of [...seed, ...ops]) {
    requireThat(op && typeof op === 'object' && !Array.isArray(op), 'op');
    if (op.type === 'file') {
      requireThat(
        fields(op, 'type', 'serial', 'model', 'kind') &&
          integer(op.serial, 1000, 9999) &&
          integer(op.model, 0, products.length - 1) &&
          (op.kind === 'sale' || op.kind === 'start'),
        'fields'
      );
      requireThat(
        !book.claims.some((c) => c.serial === op.serial && c.model !== op.model),
        'model'
      );
      requireThat(
        !book.claims.some(
          (c) => c.serial === op.serial && c.kind === op.kind && c.status !== 'rejected'
        ),
        'duplicate'
      );
      const c: Claim = {
        id: book.claims.length + 1,
        serial: op.serial,
        model: op.model,
        kind: op.kind,
        amount: products[op.model][op.kind],
        status: 'waiting',
      };
      book.claims.push(c);
      book.events.push('file ' + c.id);
    } else if (op.type === 'approve' || op.type === 'reject') {
      requireThat(fields(op, 'type', 'id') && integer(op.id, 1, book.claims.length), 'fields');
      const c = book.claims[op.id - 1];
      requireThat(c.status === 'waiting', 'review');
      c.status = op.type === 'approve' ? 'approved' : 'rejected';
      book.events.push(op.type + ' ' + c.id);
    } else if (op.type === 'pay') {
      requireThat(
        fields(op, 'type', 'ids') &&
          Array.isArray(op.ids) &&
          op.ids.length > 0 &&
          op.ids.length <= limit &&
          new Set(op.ids).size === op.ids.length,
        'batch'
      );
      const selected = op.ids.map((i) => {
        requireThat(integer(i, 1, book.claims.length), 'batch');
        return book.claims[i - 1];
      });
      requireThat(
        selected.every((c) => c.status === 'approved'),
        'batch'
      );
      const total = selected.reduce((sum, c) => sum + c.amount, 0);
      requireThat(total >= minimum, 'minimum');
      for (const c of selected) c.status = 'paid';
      book.payments.push({ ids: [...op.ids], total });
      book.events.push('pay ' + op.ids.join(','));
    } else throw Error('op');
  }
  return book;
}
export type JournalEntry = {
  number: number;
  action: Operation['type'];
  ids: number[];
  amount: number;
  before: number;
  delta: number;
  after: number;
  payout?: number;
};

export type Statement = {
  payout: number;
  event: number;
  before: number;
  after: number;
  total: number;
  items: { claim: Claim; approvedAt: number }[];
};

// Reconstruct an independent running approved balance from the recorded
// events. A payment must spend each approval once and match its item list.
export function reconcile(book: Book) {
  const running = new Map<number, Stage>();
  const approvals = new Map<number, number>();
  const statements: Statement[] = [];
  let balance = 0;
  let paid = 0;
  const journal = book.events.map((event, index): JournalEntry => {
    const [verb, keys] = event.split(' ');
    const action = verb as Operation['type'];
    const ids = keys.split(',').map(Number);
    const number = index + 1;
    const before = balance;
    requireThat(ids.length && new Set(ids).size === ids.length, 'reconcile');
    const claims = ids.map((id) => {
      const claim = book.claims[id - 1];
      requireThat(
        claim?.id === id && claim.amount === products[claim.model]?.[claim.kind],
        'reconcile'
      );
      return claim;
    });
    const amount = claims.reduce((sum, c) => sum + c.amount, 0);
    if (action === 'pay') {
      const payout = statements.length + 1;
      const batch = book.payments[payout - 1];
      requireThat(
        batch && amount >= minimum && amount === batch.total && ids.length === batch.ids.length,
        'reconcile'
      );
      const items = claims.map((claim, i) => {
        const approvedAt = approvals.get(claim.id);
        requireThat(
          batch.ids[i] === claim.id && approvedAt && running.get(claim.id) === 'approved',
          'reconcile'
        );
        running.set(claim.id, 'paid');
        return { claim, approvedAt };
      });
      balance -= amount;
      paid += amount;
      statements.push({ payout, event: number, before, after: balance, total: amount, items });
      return { number, action, ids, amount, before, delta: -amount, after: balance, payout };
    }
    const id = ids[0];
    requireThat(ids.length === 1, 'reconcile');
    if (action === 'file') {
      requireThat(!running.has(id), 'reconcile');
      running.set(id, 'waiting');
    } else {
      requireThat(
        (action === 'approve' || action === 'reject') && running.get(id) === 'waiting',
        'reconcile'
      );
      running.set(id, action === 'approve' ? 'approved' : 'rejected');
      if (action === 'approve') {
        balance += amount;
        approvals.set(id, number);
      }
    }
    return { number, action, ids, amount, before, delta: balance - before, after: balance };
  });
  const values = totals(book);
  requireThat(
    book.claims.every((c) => running.get(c.id) === c.status),
    'reconcile'
  );
  requireThat(
    statements.length === book.payments.length &&
      paid === values.paid &&
      balance === values.approved,
    'reconcile'
  );
  return { journal, statements, values };
}

export function csv(book: Book) {
  return (
    [
      'id;serial;product;action;status;euro_cents',
      ...book.claims.map((c) =>
        [c.id, 'MX-' + c.serial, products[c.model].name, c.kind, c.status, c.amount].join(';')
      ),
    ].join('\r\n') + '\r\n'
  );
}
