import { replay, totals } from './ledger.ts';
export function handle(data: unknown) {
  if (
    !data ||
    typeof data !== 'object' ||
    !('ops' in data) ||
    !Array.isArray(data.ops) ||
    Object.keys(data).length !== 1
  )
    throw Error('format');
  const book = replay(data.ops);
  return { totals: totals(book), count: book.claims.length, events: book.events.length };
}
