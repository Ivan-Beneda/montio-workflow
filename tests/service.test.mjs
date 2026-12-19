import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import { once } from 'node:events';
import { createLab } from '../scripts/serve.mjs';

let server, endpoint;
before(async () => {
  server = createLab();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  endpoint = 'http://127.0.0.1:' + server.address().port + '/api/lab';
});
after(async () => {
  server.close();
  await once(server, 'close');
});
const post = (body, contentType = 'application/json') =>
  fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });

test('loopback service recomputes itemised payouts without retaining the request', async () => {
  const ops = [
    { type: 'approve', id: 4 },
    { type: 'pay', ids: [2, 4] },
  ];
  const response = await post(JSON.stringify({ ops }), 'application/json;charset=utf-8');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    count: 4,
    events: 9,
    totals: { waiting: 3500, approved: 0, paid: 27000, rejected: 0 },
  });
  const clean = await post(JSON.stringify({ ops: [] }));
  assert.deepEqual((await clean.json()).totals, {
    waiting: 13000,
    approved: 12000,
    rejected: 0,
    paid: 5500,
  });
});

test('malformed, incomplete and duplicate demo operations fail without reflecting the request', async () => {
  assert.equal((await fetch(endpoint)).status, 405);
  assert.equal((await post('{}', 'text/plain')).status, 415);
  for (const body of [
    '{',
    '[]',
    '{}',
    '{"ops":[],"unknown":0}',
    '{"ops":[{"type":"pay","ids":[2,2]}]}',
    '{"ops":[{"type":"approve","id":4,"amount":10}]}',
  ]) {
    const response = await post(body);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'Request refused' });
  }
});

test('the 32 KiB limit applies to fixed and streamed bodies', async () => {
  const valid = '{"ops":[]}'.padEnd(32768, ' ');
  assert.equal((await post(valid)).status, 200);
  assert.equal((await post(valid + ' ')).status, 413);
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode(valid));
      c.enqueue(new Uint8Array([32]));
      c.close();
    },
  });
  const chunked = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: stream,
    duplex: 'half',
  });
  assert.equal(chunked.status, 413);
});
