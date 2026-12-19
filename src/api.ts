import { replay, reconcile } from './ledger.ts';
export function handle(data: unknown) {
  if (
    !data ||
    typeof data !== 'object' ||
    !('ops' in data) ||
    !Object.hasOwn(data, 'ops') ||
    !Array.isArray(data.ops) ||
    Object.keys(data).length !== 1
  )
    throw Error('format');
  const book = replay(data.ops);
  const { values, journal } = reconcile(book);
  return { totals: values, count: book.claims.length, events: journal.length };
}
