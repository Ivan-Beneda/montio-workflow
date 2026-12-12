import { $, $$, t, ready, read, store, toast, download, sk } from './ui.js';
import { replay, totals, csv, products, minimum, limit } from './ledger.ts';
import './style.css';
const euro = (v) =>
  new Intl.NumberFormat(sk ? 'sk-SK' : 'en-IE', { style: 'currency', currency: 'EUR' }).format(
    v / 100
  );
const names = {
  waiting: t('Čaká na schválenie', 'Pending'),
  paid: t('Vyplatené', 'Paid'),
  approved: t('Schválené', 'Approved'),
  rejected: t('Zamietnuté', 'Rejected'),
  sale: t('Predaj', 'Sale'),
  start: t('Spustenie', 'Commissioning'),
  file: t('Nová žiadosť', 'Claim filed'),
  approve: t('Schválenie', 'Approved'),
  reject: t('Zamietnutie', 'Rejected'),
  pay: t('Výplata', 'Settled'),
};
const messages = {
  duplicate: t('Táto odmena už bola uplatnená.', 'There is already a claim for that action.'),
  minimum: t('Minimum ukážkovej výplaty je 50 €.', 'The example payout minimum is €50.'),
  model: t('Kód už patrí inému modelu.', 'This example ID belongs to another model.'),
  limit: t(
    'Denník je plný. Exportuj CSV a začni odznova.',
    'Session full. Export the CSV and start over.'
  ),
};
let log = read('montio.demo.v1', []),
  role = 'partner',
  filter = 'all',
  mode = 'online',
  revision = 0;
try {
  replay(log);
} catch {
  log = [];
}
const book = () => replay(log);
const root = $('#app');
root.innerHTML = `
<header class="row"><div class="brand"><svg viewBox="0 0 42 38" width="38" aria-hidden="true"><path fill="#c6ef80" d="M1 37V14L12 1l9 10 9-10 11 13v23H31V17L21 29 11 17v20Z"/></svg>Montio</div>
<span class="flag">DEMO</span><button class="network push" id="network"></button></header>
<div id="inside">
<nav class="row" aria-label="${t('Roly', 'Roles')}">
${[
  ['partner', t('Partner', 'Partner')],
  ['review', t('Schvaľovanie', 'Review')],
  ['cash', t('Výplaty', 'Payouts')],
  ['audit', t('História', 'History')],
]
  .map(([k, n]) => '<button data-role="' + k + '">' + n + '</button>')
  .join('')}
</nav>
<div class="row title"><div><p>Teplomont Demo</p><h1></h1></div><button id="new" class="primary push">＋ ${t('Nová žiadosť', 'New claim')}</button></div>
<div class="metrics"></div>
<div class="sheet"><div class="row controls"><h2></h2><select class="push" aria-label="${t('Stav', 'Status')}" id="filter"><option value="all">${t('Všetky stavy', 'All statuses')}</option>${['waiting', 'approved', 'paid', 'rejected'].map((k) => '<option value="' + k + '">' + names[k] + '</option>').join('')}</select><button id="export">↓ CSV</button></div><div id="rows"></div><div id="settle"></div></div>
<footer><span id="sync" role="status"></span> <button id="reset">${t('Nová ukážka', 'New demo')}</button></footer>
<p class="small">${t('Fiktívne údaje. Odmeny sa nevyplácajú. Simulácia sa ukladá v tomto prehliadači. Server kontroluje priebeh pri pripojení.', 'Fictional data. No money changes hands. This browser saves the demo. When connected, the server verifies the sequence of actions.')}</p>
</div>
<dialog id="entry"><form id="claim"><div class="row"><h2>${t('Žiadosť o odmenu', 'Claim a reward')}</h2><button type="button" class="push dismiss" aria-label="${t('Zatvoriť', 'Close')}">×</button></div>
<label>${t('Model', 'Model')}<select id="model">${products.map((p, i) => '<option value="' + i + '">' + p.name + '</option>').join('')}</select></label>
<label>${t('Úkon', 'Action')}<select id="kind"><option value="start">${names.start}</option><option value="sale">${names.sale}</option></select></label>
<label>${t('Ukážkový kód zariadenia', 'Example device ID')}<select id="serial"></select></label>
<div class="row segment"><span>${t('Odmena', 'Reward')}</span><strong id="rate" class="push"></strong></div>
<p id="error" role="alert"></p>
<button class="primary" type="submit">${t('Uložiť žiadosť', 'Submit claim')}</button></form></dialog>
<dialog id="restart"><h2>${t('Začať odznova?', 'Start over?')}</h2><p>${t('V tomto prehliadači sa obnovia pôvodné ukážkové prípady.', 'This browser will restore the original example cases.')}</p><div class="row"><button id="yes" class="primary">${t('Obnoviť', 'Reset demo')}</button><button class="dismiss">${t('Späť', 'Cancel')}</button></div></dialog>`;
function draw() {
  const b = book(),
    values = totals(b);
  for (const e of $$('[data-role]'))
    e.setAttribute('aria-pressed', String(e.dataset.role === role));
  $('#network').textContent = mode === 'online' ? '● Online' : '○ Offline';
  $('#network').setAttribute(
    'aria-label',
    mode === 'online'
      ? t('● Online · Simulovať odpojenie', '● Online · Simulate offline mode')
      : t('○ Offline · Obnoviť spojenie', '○ Offline · Reconnect')
  );
  $('h1').textContent = {
    partner: t('Prehľad', 'Overview'),
    review: t('Kontrola žiadostí', 'Review claims'),
    cash: t('Výplata odmien', 'Settle rewards'),
    audit: t('História zmien', 'Activity history'),
  }[role];
  $('#new').hidden = role !== 'partner';
  $('.metrics').innerHTML = ['approved', 'waiting', 'paid']
    .map(
      (k, i) =>
        '<section><p>' +
        (i ? names[k] : t('Zostatok na výplatu', 'Available to pay')) +
        '</p><strong>' +
        euro(values[k]) +
        '</strong></section>'
    )
    .join('');
  $('.controls h2').textContent =
    role === 'audit'
      ? t('Udalosti', 'Events')
      : role === 'cash'
        ? t('Schválené odmeny', 'Approved rewards')
        : role === 'review'
          ? t('Na posúdenie', 'To review')
          : t('Moje žiadosti', 'My claims');
  $('#filter').hidden = role !== 'partner';
  $('#filter').value = filter;
  const cases = b.claims.filter((c) =>
    role === 'cash'
      ? c.status === 'approved'
      : role === 'review'
        ? c.status === 'waiting'
        : filter === 'all' || filter === c.status
  );
  const rows =
    role === 'audit'
      ? b.events.map((ev, i) => {
          const [action, ids] = ev.split(' ');
          return (
            '<article class="evt"><span>№ ' +
            (i + 1) +
            '</span><b>' +
            names[action] +
            '</b><span>#' +
            ids.split(',').join(', #') +
            '</span></article>'
          );
        })
      : cases.map(
          (c) =>
            `<article><div class="id">#${String(c.id).padStart(3, '0')}</div><div><b>${products[c.model].name}</b><p class="small">MX-${c.serial} · ${names[c.kind]}</p></div><strong>${euro(c.amount)}</strong>${role === 'review' ? '<div class="row"><button class="primary" data-approve="' + c.id + '">' + t('Schváliť', 'Approve') + '</button><button data-reject="' + c.id + '">' + t('Zamietnuť', 'Reject') + '</button></div>' : role === 'cash' ? '<input type="checkbox" name="payment" aria-label="#' + c.id + '" value="' + c.id + '" checked>' : '<span class="state ' + c.status + '">' + names[c.status] + '</span>'}</article>`
        );
  $('#rows').innerHTML =
    rows.reverse().join('') ||
    '<p class="empty">' + t('Žiadne zodpovedajúce prípady.', 'No matching cases.') + '</p>';
  $('#settle').innerHTML =
    role === 'cash'
      ? `<p>${t('Minimum na výplatu', 'Minimum payout')} ${euro(minimum)}</p><button class="primary" id="pay"></button>`
      : '';
  if (role === 'cash') updatePayment();
}
const selection = () => $$('[name=payment]:checked').map((i) => +i.value);
function updatePayment() {
  const ids = selection(),
    amount = book()
      .claims.filter((c) => ids.includes(c.id))
      .reduce((a, c) => a + c.amount, 0);
  $('#pay').disabled = amount < minimum;
  $('#pay').textContent = t('Simulovať výplatu', 'Simulate payout') + ' · ' + euro(amount);
}
async function verify() {
  const id = ++revision,
    txt = $('#sync');
  if (mode === 'offline' || !navigator.onLine) {
    txt.textContent = t('Lokálny režim. Čaká na spojenie.', 'Local mode. Waiting for connection.');
    return;
  }
  txt.textContent = t('Kontrolujem priebeh…', 'Checking activity…');
  try {
    const path = location.pathname.startsWith('/play/') ? '/api/montio' : '/api/lab';
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ops: log }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (id !== revision) return;
    const sum = totals(book());
    if (
      data.count !== book().claims.length ||
      data.events !== book().events.length ||
      Object.keys(sum).some((key) => sum[key] !== data.totals?.[key])
    )
      throw Error();
    txt.textContent =
      t('✓ Server overil priebeh', '✓ Server verified') +
      ' · ' +
      data.events +
      ' ' +
      t('udalostí', 'events');
  } catch {
    if (id === revision)
      txt.textContent = t(
        'Miestna ukážka · overenie nedostupné',
        'Local demo · verification unavailable'
      );
  }
}
function apply(next) {
  const list = next ? [...log, next] : [];
  try {
    replay(list);
  } catch (e) {
    const msg = messages[e.message] || t('Neplatná operácia.', 'Invalid action.');
    if ($('#entry').open) $('#error').textContent = msg;
    else toast(msg);
    return false;
  }
  log = list;
  if (!store('montio.demo.v1', log)) toast(t('Úložisko nedostupné.', 'Storage unavailable.'));
  draw();
  verify();
  return true;
}
function updateRate() {
  $('#rate').textContent = euro(products[+$('#model').value][$('#kind').value]);
  $('#error').textContent = '';
}
$('#new').onclick = () => {
  const serials = Array.from({ length: limit + 6 }, (_, i) => 1001 + i);
  $('#serial').innerHTML = serials
    .map((k) => '<option value="' + k + '">MX-' + k + '</option>')
    .join('');
  $('#serial').value = serials.find((k) => !book().claims.some((c) => c.serial === k));
  updateRate();
  $('#entry').showModal();
};
$('#claim').onchange = updateRate;
$('#claim').onsubmit = (e) => {
  e.preventDefault();
  filter = 'all';
  if (
    apply({
      type: 'file',
      serial: +$('#serial').value,
      model: +$('#model').value,
      kind: $('#kind').value,
    })
  )
    $('#entry').close();
};
$('#filter').onchange = (e) => {
  filter = e.target.value;
  draw();
};
$('#export').onclick = () =>
  download('montio-demo.csv', '\ufeff' + csv(book()), 'text/csv;charset=utf-8');
$('#network').onclick = () => {
  mode = mode === 'online' ? 'offline' : 'online';
  draw();
  verify();
};
$('#reset').onclick = () => $('#restart').showModal();
$('#yes').onclick = () => {
  role = 'partner';
  filter = 'all';
  mode = 'online';
  apply(null);
  $('#restart').close();
};
$('#rows').onchange = (e) => {
  if (e.target.name === 'payment') updatePayment();
};
root.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const { role: tab, approve, reject } = button.dataset;
  if (tab) {
    role = tab;
    filter = 'all';
    draw();
  }
  if (approve || reject) apply({ type: approve ? 'approve' : 'reject', id: +(approve || reject) });
  if (button.id === 'pay') apply({ type: 'pay', ids: selection() });
  if (button.classList.contains('dismiss')) button.closest('dialog').close();
});
addEventListener('online', verify);
addEventListener('offline', verify);
draw();
ready();
verify();
