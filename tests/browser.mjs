import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { createLab } from '../scripts/serve.mjs';
import { replay, reconcile } from '../src/ledger.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let browser,
  server,
  base,
  audits = 0;
const storageKey = 'ib.montio.demo.v1';
const errors = [],
  external = [];
before(async () => {
  server = createLab();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch({ channel: process.env.CHANNEL });
});
after(async () => {
  await browser?.close();
  server.close();
  await once(server, 'close');
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log('Axe checks passed', audits);
});

async function fresh(lang, width, { context, mounted = false, sample, mock } = {}) {
  context ||= await browser.newContext();
  const p = await context.newPage();
  const posts = [];
  p.setDefaultTimeout(7500);
  await p.setViewportSize({ width, height: width < 600 ? 810 : 920 });
  p.on('pageerror', (error) => errors.push(error.message));
  await p.addInitScript({ path: require.resolve('axe-core/axe.min.js') });
  if (sample !== undefined)
    await p.addInitScript(({ key, value }) => localStorage.setItem(key, value), {
      key: storageKey,
      value: JSON.stringify(sample),
    });
  await p.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== new URL(base).origin) {
      external.push(url.hostname);
      return route.abort();
    }
    const prefix = '/play/montio-workflow/';
    if (mounted && url.pathname.startsWith(prefix)) {
      return route.fulfill({
        response: await route.fetch({ url: base + url.pathname.slice(prefix.length) }),
      });
    }
    if (req.method() === 'POST') {
      const expected = mounted ? '/api/montio' : '/api/lab';
      if (url.pathname !== expected || url.search) errors.push('Unexpected verification route');
      posts.push(req.postDataJSON());
      if (mock?.value) return route.fulfill(mock.value);
      if (mounted) return route.fulfill({ response: await route.fetch({ url: base + 'api/lab' }) });
    }
    return route.continue();
  });
  await p.goto(base + (mounted ? 'play/montio-workflow/' : '') + '?lang=' + lang);
  await p.waitForSelector('body[data-ready=true]');
  assert.equal(await p.getAttribute('html', 'lang'), lang);
  return { p, posts };
}

const body = async (p) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey);
const ready = (p) => p.waitForSelector('#sync[data-state=ok]');
const role = (p, name) => enter(p, '[data-role="' + name + '"]');
const closed = (p, name) => p.locator('#' + name + '[open]').waitFor({ state: 'hidden' });
const focus = (p, s) => p.evaluate((q) => document.activeElement.matches(q), s);
const enter = (page, selector) => page.locator(selector).press('Enter');
const read = (page, selector) => page.locator(selector).innerText();
async function audit(page) {
  const report = await page.evaluate(async () => {
    const rules = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    return {
      violations: rules.violations.map((v) => [v.id, v.nodes[0].target]),
      overflow: [document.documentElement, ...document.querySelectorAll('dialog[open]')].some(
        (el) => el.scrollWidth > el.clientWidth + 1
      ),
      ids: ids.length === new Set(ids).size,
    };
  });
  assert.deepEqual(report, { violations: [], overflow: false, ids: true });
  audits++;
}
async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), enter(page, selector)]);
  const stream = await file.createReadStream();
  const parts = [];
  for await (const chunk of stream) parts.push(chunk);
  return Buffer.concat(parts);
}

for (const [lang, width, mounted] of [
  ['sk', 1366, false],
  ['en', 375, true],
  ['sk', 288, true],
  ['en', 890, false],
]) {
  test(
    lang + ' ' + width + ' px · off-network pair, bulk review, payout and recovery',
    async () => {
      const { p, posts } = await fresh(lang, width, { mounted });
      await ready(p);
      await audit(p);
      await p.fill('#query', 'aqua');
      await p.selectOption('#filter', 'approved');
      assert.equal(await p.locator('#rows tbody tr').count(), 1);
      const filtered = (await download(p, '#export')).toString('utf8');
      assert.equal(filtered.trim().split('\r\n').length, 2);
      assert.match(filtered, /MX-1002/);
      await p.fill('#query', '');
      await p.selectOption('#filter', 'all');
      await enter(p, '[data-sort=id]');
      assert.equal(await p.locator('tbody tr').first().getAttribute('data-row'), '1');
      assert.ok(await focus(p, '[data-sort=id]'));
      await enter(p, '[data-see="3"]');
      assert.ok(await focus(p, '#detail-heading'));
      await p.keyboard.press('Escape');
      assert.ok(await focus(p, '[data-see="3"]'));

      await enter(p, '#network');
      await enter(p, '#new');
      await p.selectOption('#serial', '1004');
      assert.ok(await p.isDisabled('#model'));
      assert.ok(await p.isDisabled('#claim [type=submit]'));
      await p.selectOption('#serial', '1005');
      await p.selectOption('#model', '2');
      await p.selectOption('#kind', 'sale');
      await audit(p);
      await enter(p, '#claim [type=submit]');
      await closed(p, 'entry');
      await enter(p, '[data-create=start]');
      assert.equal(await p.inputValue('#serial'), '1005');
      assert.equal(await p.inputValue('#model'), '2');
      assert.ok(await p.isDisabled('#model'));
      await enter(p, '#claim [type=submit]');
      await closed(p, 'entry');
      assert.equal(posts.length, 1);
      await enter(p, '#network');
      await ready(p);
      assert.deepEqual(posts.at(-1), {
        ops: [
          { type: 'file', serial: 1005, model: 2, kind: 'sale' },
          { type: 'file', serial: 1005, model: 2, kind: 'start' },
        ],
      });

      await role(p, 'review');
      await p.check('#select-page');
      assert.equal(await p.locator('[name=review]:checked').count(), 4);
      await audit(p);
      await enter(p, '[data-action=approve]');
      assert.equal(await p.locator('#decision-lines li').count(), 4);
      await p.keyboard.press('Escape');
      assert.ok(await focus(p, '[data-action=approve]'));
      assert.equal(await p.locator('[name=review]:checked').count(), 4);
      await enter(p, '[data-action=approve]');
      await enter(p, '#confirm');
      await closed(p, 'decision');
      await ready(p);
      await role(p, 'cash');
      await p.check('[name=payment][value="3"]');
      assert.ok(await p.isDisabled('#pay'));
      assert.match(await read(p, '.bulk-title'), /15/);
      await p.check('#select-page');
      await p.uncheck('[name=payment][value="3"]');
      await enter(p, '#pay');
      await audit(p);
      const confirmed = await read(p, '#balances');
      assert.match(confirmed, /505/);
      assert.match(confirmed, /35/);
      await enter(p, '#confirm');
      await closed(p, 'decision');
      await ready(p);
      await p.waitForSelector('#batch-csv');
      await audit(p);
      const log = await body(p);
      assert.deepEqual(log.at(-1), { type: 'pay', ids: [2, 4, 5, 6] });
      assert.deepEqual(posts.at(-1), { ops: log });
      const { values } = reconcile(replay(log));
      assert.deepEqual(values, { approved: 3500, waiting: 0, rejected: 0, paid: 52500 });
      const csv = (await download(p, '#batch-csv')).toString('utf8').trim().split('\r\n');
      assert.equal(csv.length, 5);
      assert.equal(
        csv.slice(1).reduce((sum, line) => sum + Number(line.split(';').at(-1)), 0),
        47000
      );
      const pdf = await p.pdf({ format: 'A4', printBackground: true });
      assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 1);
      await enter(p, '[data-jump="6"]');
      await p.waitForSelector('[data-see="6"][aria-current=true]');
      await enter(p, '#return');
      await p.waitForSelector('#batch-csv');
      assert.ok(await focus(p, '[data-event="14"]'));
      await enter(p, '#next');
      assert.equal(await p.locator('#rows tbody tr').count(), 6);
      await enter(p, '#previous');
      await p.selectOption('#activity', 'pay');
      assert.equal(await p.locator('#rows tbody tr').count(), 2);
      await p.fill('#query', 'MX-1005');
      assert.match(await read(p, '#breakdown'), /470/);
      await p.fill('#query', 'M-002');
      assert.equal(await p.locator('#rows tbody tr').count(), 1);
      await p.reload();
      await ready(p);
      assert.deepEqual(await body(p), log);
      await enter(p, '#reset');
      await p.keyboard.press('Escape');
      assert.deepEqual(await body(p), log);
      await p.close();
    }
  );
}

test('two tabs preserve a draft and require fresh approval of a changed list', async () => {
  const { p: first } = await fresh('sk', 1220);
  const { p: second } = await fresh('en', 375, { context: first.context() });
  await Promise.all([ready(first), ready(second)]);
  await enter(second, '#new');
  await second.selectOption('#serial', '1006');
  await second.selectOption('#model', '3');
  await second.selectOption('#kind', 'sale');
  await enter(first, '#new');
  await enter(first, '#claim [type=submit]');
  await closed(first, 'entry');
  await second.waitForSelector('#refresh-draft');
  assert.ok(await second.isDisabled('#claim [type=submit]'));
  await audit(second);
  await enter(second, '#refresh-draft');
  assert.equal(await second.inputValue('#serial'), '1006');
  assert.equal(await second.inputValue('#model'), '3');
  assert.equal(await second.inputValue('#kind'), 'sale');
  await enter(second, '#claim [type=submit]');
  await closed(second, 'entry');
  await first.waitForSelector('#refresh');
  assert.ok(await first.isDisabled('#new'));
  await enter(first, '#refresh');
  await ready(first);
  assert.equal((await body(first)).length, 2);
  for (const p of [first, second]) {
    await role(p, 'review');
    await p.check('#select-page');
    await enter(p, '[data-action=approve]');
  }
  await enter(first, '#confirm');
  await closed(first, 'decision');
  await second.waitForSelector('#decision .error:not(:empty)');
  assert.ok(await second.isDisabled('#confirm'));
  await second.keyboard.press('Escape');
  await enter(second, '#refresh');
  await ready(second);
  assert.equal(await second.locator('[name=review]').count(), 0);
  assert.deepEqual(
    (await body(second)).map((c) => c.type),
    ['file', 'file', 'approve', 'approve', 'approve', 'approve']
  );
  await first.context().close();
});

test('rejected claims allow a fresh filing, with the original decision retained', async () => {
  const { p } = await fresh('en', 360);
  await ready(p);
  await role(p, 'review');
  await p.check('[name=review][value="3"]');
  await enter(p, '[data-action=reject]');
  await enter(p, '#confirm');
  await closed(p, 'decision');
  await enter(p, '[data-filter=rejected]');
  await enter(p, '[data-create=sale]');
  assert.equal(await p.inputValue('#serial'), '1003');
  assert.equal(await p.inputValue('#model'), '1');
  await enter(p, '#claim [type=submit]');
  await closed(p, 'entry');
  await ready(p);
  const records = replay(await body(p)).claims.filter((c) => c.serial === 1003);
  assert.deepEqual(
    records.map((c) => c.status),
    ['rejected', 'waiting']
  );
  await p.close();
});

test('mismatched and missing responses cannot display a verified state', async () => {
  const mock = { value: { json: { totals: {}, events: 7, count: 4 } } };
  const { p } = await fresh('en', 650, { mock });
  await p.waitForSelector('#sync[data-state=error]');
  assert.match(await read(p, '#sync'), /could not confirm/);
  mock.value = { status: 503, body: 'Unavailable' };
  await enter(p, '#retry');
  await p.waitForSelector('#sync[data-state=error]');
  assert.match(await read(p, '#sync'), /unavailable/);
  mock.value = null;
  await enter(p, '#retry');
  await ready(p);
  await p.context().setOffline(true);
  await p.waitForSelector('#network:disabled');
  assert.equal(await read(p, '#network'), 'Offline');
  await p.context().setOffline(false);
  await ready(p);
  await p.close();
});

test('an unreadable local record stays untouched until explicit reset', async () => {
  const sample = [{ type: 'unsupported' }];
  const { p, posts } = await fresh('sk', 320, { sample });
  await p.waitForSelector('#warning');
  assert.ok(await p.isDisabled('#new'));
  assert.equal(posts.length, 0);
  await enter(p, '#reset');
  await p.keyboard.press('Escape');
  assert.deepEqual(await body(p), sample);
  await enter(p, '#reset');
  await enter(p, '#yes');
  await closed(p, 'restart');
  await ready(p);
  assert.deepEqual(await body(p), []);
  assert.deepEqual(posts, [{ ops: [] }]);
  await p.close();
});

test('a large statement retains every claim and prints on multiple pages', async () => {
  const sample = [];
  for (let i = 0; i < 70; i++) {
    sample.push(
      { type: 'file', serial: 2000 + i, kind: 'sale', model: i % 4 },
      { type: 'approve', id: 5 + i }
    );
  }
  sample.push({ type: 'pay', ids: Array.from({ length: 70 }, (_, i) => i + 5) });
  const { p } = await fresh('en', 365, { sample });
  await ready(p);
  await role(p, 'cash');
  await enter(p, '#go-paid');
  assert.equal(await p.locator('#detail .items li').count(), 70);
  await audit(p);
  const pdf = await p.pdf({ format: 'A4', printBackground: true });
  assert.ok(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g).length > 1);
  assert.equal(await p.locator('#paper tbody tr').count(), 70);
  const csv = (await download(p, '#batch-csv')).toString('utf8').trim().split('\r\n');
  assert.equal(csv.length, 71);
  await p.close();
});
