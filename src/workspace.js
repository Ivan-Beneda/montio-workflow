import { replay, reconcile } from './ledger.ts';

// The v1 record remains a plain list of the existing demo operations.
// A tab writes only on top of the exact snapshot the operator reviewed.
export const key = 'ib.montio.demo.v1';

function snapshot() {
  let raw;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { volatile: true, log: [] };
  }
  try {
    const log = raw === null ? [] : JSON.parse(raw);
    reconcile(replay(log));
    return { raw, log };
  } catch {
    // Leave an unreadable record alone until the operator explicitly resets it.
    return { raw, invalid: true, log: [] };
  }
}

export function workspace(onChange) {
  let current = snapshot();
  const check = () => {
    if (current.volatile || current.stale) return;
    const disk = snapshot();
    if (disk.volatile || disk.raw !== current.raw) {
      current = { ...current, stale: true };
      onChange();
    }
  };
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) check();
  });
  window.addEventListener('pageshow', check);

  function write(expected, operations) {
    check();
    if (current.stale || expected !== current.log) throw Error('stale');
    if (current.invalid && operations !== null) throw Error('invalid');
    const log = operations === null ? [] : [...current.log, ...operations];
    reconcile(replay(log));
    const raw = JSON.stringify(log);
    if (!current.volatile) {
      try {
        localStorage.setItem(key, raw);
      } catch {
        throw Error('storage');
      }
    }
    current = { raw, log, volatile: current.volatile };
  }

  return {
    get value() {
      return current;
    },
    reload() {
      current = snapshot();
    },
    async commit(expected, operations) {
      if (navigator.locks?.request) {
        return navigator.locks.request(key, () => write(expected, operations));
      }
      return write(expected, operations);
    },
  };
}

export async function verify(log, signal) {
  const path = location.pathname.startsWith('/play/') ? '/api/montio' : '/api/lab';
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ops: log }),
    signal,
  });
  if (!res.ok) {
    if (res.status === 400 || res.status === 413) throw Error('rejected');
    throw Error('unavailable');
  }
  const data = await res.json();
  const book = replay(log);
  const { values, journal } = reconcile(book);
  if (
    data?.count !== book.claims.length ||
    data.events !== journal.length ||
    Object.keys(values).some((key) => values[key] !== data.totals?.[key])
  ) {
    throw Error('mismatch');
  }
  return data.events;
}
