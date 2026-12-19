import { $, $$, t, ready, download } from './ui.js';
import { replay, csv, products, limit, reconcile } from './ledger.ts';
import { preview, linked, claimCSV, statementCSV, journalCSV, byActivity } from './reports.ts';
import { workspace, verify } from './workspace.js';
import { icon, deviceArt } from './marks.js';
import {
  claimsTable,
  confirmation,
  decisions,
  detailClaim,
  detailStatement,
  euro,
  heading,
  journalTable,
  messages,
  metrics,
  names,
  noSelection,
  paper,
  payoutRef,
  ref,
  shell,
  toolbar,
  payoutSummary,
} from './views.js';
import './style.css';

const root = $('#app');
root.innerHTML = shell();
document.title = 'Montio · ' + heading.partner;
const lab = workspace(warnStale);
const size = 8;
const rows = $('#rows');
const stateFor = (role) => ({
  role,
  page: 0,
  query: '',
  filter: 'all',
  activity: 'all',
  sort: 'id',
  order: -1,
  focused: 0,
  selected: new Set(),
});
let state = stateFor('partner');
let trail = [];
let book, journal, statements, values, pageRows, matches, currentStatement;
let revision = 0,
  online = true,
  working = false,
  pending = null;

function recompute() {
  book = replay(lab.value.log);
  ({ journal, statements, values } = reconcile(book));
}
function disabled() {
  return lab.value.stale || lab.value.invalid;
}
function message(error) {
  return messages[error.message] || messages.fallback;
}
function warnStale() {
  renderWarning();
  const notice = document.querySelector('dialog[open] .error');
  if (notice) notice.textContent = messages.stale;
  checkServer();
}

function renderWarning() {
  const { stale, invalid, volatile } = lab.value;
  $('#warning').hidden = !(stale || invalid || volatile);
  $('#warning p').textContent = stale
    ? messages.stale
    : invalid
      ? messages.invalid
      : volatile
        ? messages.volatile
        : '';
  $('#refresh').hidden = !stale;
  $('#refresh-draft').hidden = !stale;
  $('#reset').disabled = $('#yes').disabled = !!stale;
  $('#confirm').disabled = !!disabled();
  if (disabled()) $('#claim [type=submit]').disabled = true;
  $('#new').disabled = !!disabled();
  for (const b of $$('[data-create]')) b.disabled = !!disabled();
  if (disabled()) for (const b of $$('[data-action]')) b.disabled = true;
}

async function checkServer() {
  const n = ++revision;
  const sync = $('#sync');
  const connected = online && navigator.onLine;
  const button = $('#network');
  button.textContent = connected ? 'Online' : 'Offline';
  button.disabled = !navigator.onLine;
  button.dataset.online = String(connected);
  button.setAttribute(
    'aria-label',
    !navigator.onLine
      ? t('Offline · Prehliadač je bez pripojenia', 'Offline · Your browser has no connection')
      : online
        ? t('Online · Simulovať odpojenie', 'Online · Simulate offline mode')
        : t('Offline · Obnoviť spojenie', 'Offline · Reconnect')
  );
  $('#retry').hidden = true;
  sync.dataset.state = 'local';
  if (disabled()) {
    sync.textContent = t('Overenie je pozastavené.', 'Verification paused.');
    return;
  }
  if (!connected) {
    sync.textContent = t(
      'Pracujete lokálne. Po pripojení sa priebeh overí.',
      'Working locally. Reconnect to check the journal.'
    );
    return;
  }
  sync.textContent = t('Overujem denník…', 'Checking journal…');
  try {
    const count = await verify(lab.value.log, AbortSignal.timeout(6000));
    if (revision !== n) return;
    sync.dataset.state = 'ok';
    sync.textContent =
      t('Server overil denník', 'Journal verified by server') +
      ' · ' +
      t('udalosti', 'events') +
      ' ' +
      count;
  } catch (error) {
    if (revision !== n) return;
    sync.dataset.state = 'error';
    sync.textContent =
      error.message === 'mismatch' || error.message === 'rejected'
        ? t(
            'Server nepotvrdil tento priebeh. Skontrolujte denník.',
            'The server could not confirm these records. Check the journal.'
          )
        : t('Miestna ukážka. Overenie je nedostupné.', 'Local demo. Verification unavailable.');
    $('#retry').hidden = false;
  }
}

const normalize = (s) =>
  String(s)
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const identify = (c) => [
  ref(c.id),
  'MX-' + c.serial,
  products[c.model].name,
  names[c.kind],
  names[c.status],
];
const unique = (row) => row.number || row.id;
const inView = () => (state.role === 'audit' ? journal : book.claims);
const rowAnchor = () =>
  state.role === 'audit'
    ? '[data-event="' + state.focused + '"]'
    : '[data-see="' + state.focused + '"]';
const selected = () => book.claims.filter((c) => state.selected.has(c.id));

function filtered() {
  const q = normalize(state.query);
  return inView()
    .filter((row) => {
      if (state.role === 'audit') {
        if (state.activity !== 'all' && row.action !== state.activity) return false;
        const fields = [
          ref(row.number),
          names[row.action],
          row.payout ? payoutRef(row.payout) : '',
          ...row.ids.flatMap((id) => identify(book.claims[id - 1])),
        ];
        return !q || fields.some((f) => normalize(f).includes(q));
      }
      const stage =
        state.role === 'cash' ? 'approved' : state.role === 'review' ? 'waiting' : state.filter;
      if (stage !== 'all' && row.status !== stage) return false;
      return !q || identify(row).some((f) => normalize(f).includes(q));
    })
    .sort(
      (a, b) =>
        state.order * ((state.sort === 'amount' ? a.amount - b.amount : 0) || unique(a) - unique(b))
    );
}

function selectRow(id, goToDetail = false) {
  state.focused = id;
  for (const row of $$('[data-row]')) {
    const current = +row.dataset.row === id;
    row.classList.toggle('current', current);
    row.querySelector('button').setAttribute('aria-current', String(current));
  }
  drawDetail();
  if (goToDetail) focusDetail();
}

function drawDetail() {
  const detail = $('#detail');
  currentStatement = null;
  if (!state.focused) {
    detail.innerHTML = noSelection(
      state.role,
      state.query || state.filter !== 'all' || state.activity !== 'all'
    );
    return;
  }
  const entry = state.role === 'audit' ? journal[state.focused - 1] : null;
  if (entry?.payout) {
    currentStatement = statements[entry.payout - 1];
    detail.innerHTML = detailStatement(currentStatement);
  } else {
    const claim = book.claims[(entry?.ids[0] || state.focused) - 1];
    detail.innerHTML = detailClaim(book, journal, claim, state.role, entry);
  }
  if (trail.length)
    $('#return').innerHTML =
      icon('back') + t('Späť na predošlý výber', 'Back to previous selection');
  renderWarning();
}

function updateSelection() {
  const multi = ['review', 'cash'].includes(state.role);
  const items = selected();
  $('#bulk').hidden = !multi || !(matches.length || items.length);
  if (!multi) {
    $('#bulk').replaceChildren();
    return;
  }
  let visible = 0;
  for (const input of $$('.pick input[value]')) {
    input.checked = state.selected.has(+input.value);
    if (input.checked) visible++;
  }
  const all = $('#select-page');
  if (all) {
    all.checked = visible === pageRows.length;
    all.indeterminate = !!visible && visible < pageRows.length;
  }
  $('#bulk').innerHTML = toolbar(items, state.role, visible);
  renderWarning();
}

function feedback(text) {
  $('#feedback').textContent = text;
}
function draw(focusId = 0) {
  feedback('');
  const { role, query, filter, activity } = state;
  $('h1').textContent = heading[role];
  for (const b of $$('[data-role]'))
    b.setAttribute('aria-pressed', String(b.dataset.role === role));
  $('#new').hidden = role !== 'partner';
  $('#go-paid').hidden = role !== 'cash';
  $('.metrics').innerHTML = metrics(book, values, role === 'partner' ? filter : null);
  $('#filter').hidden = role !== 'partner';
  $('#activity').hidden = role !== 'audit';
  $('#filter').value = filter;
  $('#activity').value = activity;
  if ($('#query').value !== query) $('#query').value = query;
  $('#query').placeholder =
    role === 'audit'
      ? t('Doklad, udalosť, kód', 'Reference, event or ID')
      : t('Kód, model, žiadosť', 'Device, model or ID');
  $('#query').setAttribute('aria-label', $('#query').placeholder);
  $('#queue-heading').textContent = {
    partner: t('Zoznam žiadostí', 'Claims'),
    review: t('Na posúdenie', 'Awaiting review'),
    cash: t('Schválené žiadosti', 'Approved claims'),
    audit: t('Zmeny zostatku', 'Balance activity'),
  }[role];
  matches = filtered();
  if (focusId) {
    const index = matches.findIndex((c) => unique(c) === focusId);
    if (index >= 0) {
      state.page = Math.floor(index / size);
      state.focused = focusId;
    }
  }
  state.page = Math.min(state.page, Math.max(0, Math.ceil(matches.length / size) - 1));
  pageRows = matches.slice(state.page * size, (state.page + 1) * size);
  if (!pageRows.some((c) => unique(c) === state.focused))
    state.focused = pageRows.length ? unique(pageRows[0]) : 0;
  const hasFilter = !!query || filter !== 'all' || activity !== 'all';
  const empty = `<div class="empty">
    <p>${
      hasFilter
        ? t('Žiaden záznam nevyhovuje filtru.', 'No records match these filters.')
        : t('Žiadne ďalšie položky na spracovanie.', 'No more items to process.')
    }</p>
    <button id="empty-action">${hasFilter ? t('Zrušiť filtre', 'Clear filters') : role === 'cash' ? t('Otvoriť kontrolu', 'Go to review') : t('Otvoriť žiadosti', 'Go to claims')}</button>
  </div>`;
  rows.innerHTML = !pageRows.length
    ? empty
    : role === 'audit'
      ? journalTable(pageRows, state)
      : claimsTable(pageRows, state);
  $('#export').disabled = !matches.length;
  $('#export').setAttribute(
    'aria-label',
    role === 'audit'
      ? t('CSV · vybrané udalosti', 'CSV · matching events')
      : t('CSV · žiadosti podľa filtra', 'CSV · matching claims')
  );
  const count = matches.length;
  const first = state.page * size;
  const range = count ? first + 1 + '–' + (first + pageRows.length) + ' / ' + count : '0';
  $('#matches').textContent =
    range +
    (role !== 'audit' && count
      ? ' · ' + t('Spolu', 'Total') + ' ' + euro(matches.reduce((sum, c) => sum + c.amount, 0))
      : '');
  $('#pages').hidden = count <= size;
  $('#previous').disabled = state.page === 0;
  $('#next').disabled = first + size >= count;
  const summarise = role === 'audit' && activity === 'pay' && matches.length;
  $('#breakdown').hidden = !summarise;
  $('#breakdown').innerHTML = summarise
    ? payoutSummary(byActivity(matches.map((event) => statements[event.payout - 1])))
    : '';
  updateSelection();
  drawDetail();
  renderWarning();
}

function focusDetail() {
  $('#detail-heading').focus({ preventScroll: true });
  if (matchMedia('(max-width: 860px)').matches) $('#detail').scrollIntoView({ block: 'start' });
  else $('#detail-heading').scrollIntoView({ block: 'nearest' });
}
function returnToList() {
  if (trail.length) {
    state = trail.pop();
    draw();
  }
  const link = $(rowAnchor()) || $('#queue-heading');
  link.focus();
  link.scrollIntoView({ block: 'nearest' });
}
function visit(role, id, onlyPayouts = false) {
  trail.push({ ...state, selected: new Set(state.selected) });
  state = stateFor(role);
  if (onlyPayouts) state.activity = 'pay';
  draw(id);
  if (id) focusDetail();
  else $('#queue-heading').focus();
}
function resetFilter() {
  state.query = '';
  state.activity = state.filter = 'all';
  state.page = 0;
  draw();
  $('#query').focus();
}

function openDialog(selector, operation) {
  const panel = $(selector);
  panel.querySelector('.error').textContent = '';
  pending = { panel, log: lab.value.log, ...operation };
  panel.showModal();
  panel.querySelector('h2').focus();
}

async function commit(operations, done) {
  if (!pending || working) return;
  const { panel, log } = pending;
  working = true;
  panel.setAttribute('aria-busy', 'true');
  try {
    await lab.commit(log, operations);
  } catch (error) {
    panel.querySelector('.error').textContent = message(error);
    return;
  } finally {
    working = false;
    panel.removeAttribute('aria-busy');
  }
  panel.close();
  pending = null;
  trail = [];
  recompute();
  done();
  checkServer();
}

function updateRate() {
  const device = linked(book, +$('#serial').value);
  const known = device.model !== undefined;
  $('#model').disabled = known;
  if (known) $('#model').value = String(device.model);
  const model = +$('#model').value;
  const kind = $('#kind').value;
  const other = device[kind];
  const duplicate = other && other.status !== 'rejected';
  $('#sample-art').innerHTML = deviceArt(model);
  $('#rate').textContent = euro(products[model][kind]);
  $('#linked').textContent = duplicate
    ? messages.duplicate + ' ' + ref(other.id) + ' · ' + names[other.status]
    : other
      ? t(
          'Predošlé zamietnutie zostane v denníku. Vznikne nová žiadosť.',
          'The rejected record stays in the journal. This creates a new claim.'
        )
      : known
        ? t('Model je viazaný na zvolený kód.', 'The model is linked to this device ID.')
        : t('Nové ukážkové zariadenie.', 'New sample device.');
  $('#linked').classList.toggle('attention', !!duplicate);
  $('#claim [type=submit]').disabled = !!duplicate || !!disabled();
  $('#error').textContent = lab.value.stale ? messages.stale : '';
}

function openEntry(serial = 0, kind = 'start') {
  if (disabled()) return;
  const ids = Array.from({ length: limit + 6 }, (_, i) => 1001 + i);
  for (const c of book.claims) if (!ids.includes(c.serial)) ids.push(c.serial);
  const occupied = new Set(book.claims.map((c) => c.serial));
  $('#serial').replaceChildren(...ids.map((n) => new Option('MX-' + n, String(n))));
  $('#serial').value = String(serial || ids.find((n) => !occupied.has(n)));
  $('#model').value = '0';
  $('#kind').value = kind;
  updateRate();
  openDialog('#entry', {});
}

function openDecision(action) {
  if (disabled()) return;
  try {
    const view = preview(
      lab.value.log,
      action,
      selected().map((c) => c.id)
    );
    const display = confirmation(view);
    $('#decision-title').textContent = display.title;
    $('#decision-summary').textContent = display.summary;
    $('#decision-lines').innerHTML = display.rows;
    $('#balances').innerHTML = display.totals;
    $('#confirm').textContent = decisions[action];
    $('#confirm').classList.toggle('danger', action === 'reject');
    openDialog('#decision', { view });
    $('#decision-lines').scrollTop = 0;
  } catch (error) {
    feedback(message(error));
  }
}

function confirmDecision() {
  const { action, operations, claims } = pending.view;
  commit(operations, () => {
    state.selected.clear();
    state.query = '';
    state.page = 0;
    if (action === 'pay') {
      state = stateFor('audit');
      draw(journal.at(-1).number);
      focusDetail();
    } else {
      draw();
      $('#queue-heading').focus();
      feedback(names[action] + ' · ' + claims.length);
    }
  });
}

function exportCSV(name, value) {
  download('montio-' + name + '.csv', '\ufeff' + value, 'text/csv;charset=utf-8');
}

$('#new').onclick = () => openEntry();
$('#claim').onchange = updateRate;
$('#claim').onsubmit = (event) => {
  event.preventDefault();
  const operation = {
    type: 'file',
    serial: +$('#serial').value,
    model: +$('#model').value,
    kind: $('#kind').value,
  };
  commit([operation], () => {
    state = stateFor('partner');
    const id = book.claims.at(-1).id;
    draw(id);
    $(rowAnchor()).focus();
    feedback(t('Žiadosť bola pridaná', 'Claim filed') + ' · ' + ref(id));
  });
};
$('#confirm').onclick = confirmDecision;
$('#filter').onchange = (event) => {
  state.filter = event.target.value;
  state.page = 0;
  draw();
};
$('#activity').onchange = (event) => {
  state.activity = event.target.value;
  state.page = 0;
  draw();
};
$('#query').oninput = (event) => {
  state.query = event.target.value;
  state.page = 0;
  draw();
};
$('#network').onclick = () => {
  online = !online;
  checkServer();
};
$('#retry').onclick = checkServer;
$('#go-paid').onclick = () => visit('audit', 0, true);
$('#reset').onclick = () => openDialog('#restart', {});
$('#yes').onclick = () =>
  commit(null, () => {
    state = stateFor('partner');
    draw();
    $('h1').focus();
  });
function loadChanges() {
  lab.reload();
  recompute();
  state.selected.clear();
  trail = [];
  draw();
  checkServer();
}
$('#refresh').onclick = () => {
  loadChanges();
  $('#queue-heading').focus();
};
$('#refresh-draft').onclick = () => {
  loadChanges();
  pending.log = lab.value.log;
  updateRate();
  if (lab.value.invalid) $('#error').textContent = messages.invalid;
  $('#serial').focus();
};
$('#backup').onclick = $('#all-csv').onclick = () => exportCSV('demo', csv(book));
$('#export').onclick = () =>
  state.role === 'audit'
    ? exportCSV('journal', journalCSV(matches))
    : exportCSV(
        'claims',
        claimCSV(
          book,
          matches.map((c) => c.id)
        )
      );

for (const id of ['previous', 'next']) {
  $('#' + id).onclick = () => {
    state.page += id === 'previous' ? -1 : 1;
    draw();
    $('#queue-heading').focus();
  };
}

rows.onchange = (event) => {
  const input = event.target;
  const ids = input.id === 'select-page' ? pageRows.map(unique) : [+input.value];
  for (const id of ids) {
    if (input.checked) state.selected.add(id);
    else state.selected.delete(id);
  }
  updateSelection();
};

root.addEventListener('click', (event) => {
  const b = event.target.closest('button');
  if (!b) {
    const tr = event.target.closest('tr[data-row]');
    if (tr && !event.target.closest('.pick'))
      selectRow(+tr.dataset.row, matchMedia('(max-width:860px)').matches);
    return;
  }
  if (b.classList.contains('dismiss')) {
    if (!working) b.closest('dialog').close();
    return;
  }
  const data = b.dataset;
  if (data.role) {
    state = stateFor(data.role);
    trail = [];
    draw();
  } else if (data.filter) {
    const current = state.role === 'partner' && state.filter === data.filter;
    state = stateFor('partner');
    if (!current) state.filter = data.filter;
    trail = [];
    draw();
    $('[data-filter="' + data.filter + '"]').focus({ preventScroll: true });
  } else if (data.see || data.event) {
    const move = event.detail === 0 || matchMedia('(max-width:860px)').matches;
    selectRow(+(data.see || data.event), move);
  } else if (data.action) openDecision(data.action);
  else if (data.create) openEntry(+data.device, data.create);
  else if (data.jump) visit('partner', +data.jump);
  else if (data.statement) visit('audit', statements[+data.statement - 1].event, true);
  else if (data.sort) {
    state.order = state.sort === data.sort ? -state.order : -1;
    state.sort = data.sort;
    state.page = 0;
    draw();
    $('[data-sort="' + data.sort + '"]').focus({ preventScroll: true });
  } else if (b.id === 'return') returnToList();
  else if (b.id === 'clear') {
    state.selected.clear();
    updateSelection();
    ($('#select-page') || $('#queue-heading')).focus();
  } else if (b.id === 'empty-action') {
    if (state.query || state.filter !== 'all' || state.activity !== 'all') resetFilter();
    else {
      state = stateFor(state.role === 'cash' ? 'review' : 'partner');
      trail = [];
      draw();
      $('h1').focus();
    }
  } else if (b.id === 'batch-csv' && currentStatement) {
    exportCSV(payoutRef(currentStatement.payout), statementCSV(currentStatement));
  } else if (b.id === 'print' && currentStatement) {
    $('#paper').innerHTML = paper(currentStatement);
    window.print();
  }
});

$('#detail').onkeydown = (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    returnToList();
  }
};
for (const dialog of $$('dialog')) {
  dialog.addEventListener('cancel', (event) => {
    if (working) event.preventDefault();
  });
}

window.addEventListener('beforeprint', () => {
  if (currentStatement) $('#paper').innerHTML = paper(currentStatement);
  else $('#paper').replaceChildren();
});
window.addEventListener('online', checkServer);
window.addEventListener('offline', checkServer);
recompute();
draw();
ready();
checkServer();
