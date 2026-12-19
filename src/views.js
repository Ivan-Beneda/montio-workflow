import { t, sk } from './ui.js';
import { minimum, products } from './ledger.ts';
import { linked } from './reports.ts';
import { icon, deviceArt } from './marks.js';

const currency = new Intl.NumberFormat(sk ? 'sk-SK' : 'en-IE', {
  style: 'currency',
  currency: 'EUR',
});
export const euro = (cents) => currency.format(cents / 100);
export const ref = (id) => '#' + String(id).padStart(3, '0');
export const payoutRef = (n) => 'M-' + String(n).padStart(3, '0');
export const names = {
  partner: t('Žiadosti', 'Claims'),
  review: t('Kontrola', 'Review'),
  cash: t('Výplaty', 'Payouts'),
  audit: t('Denník', 'Journal'),
  waiting: t('Na kontrolu', 'Pending'),
  paid: t('Vyplatené', 'Paid'),
  approved: t('Schválené', 'Approved'),
  rejected: t('Zamietnuté', 'Rejected'),
  sale: t('Predaj', 'Sale'),
  start: t('Spustenie', 'Commissioning'),
  file: t('Podanie', 'Filed'),
  approve: t('Schválenie', 'Approval'),
  reject: t('Zamietnutie', 'Rejection'),
  pay: t('Výplata', 'Payout'),
};
export const heading = {
  partner: t('Odmeny partnera', 'Partner rewards'),
  review: t('Kontrola žiadostí', 'Review claims'),
  cash: t('Výplaty odmien', 'Payouts'),
  audit: t('Denník odmien', 'Rewards journal'),
};
export const messages = {
  duplicate: t(
    'Na tento úkon už existuje žiadosť.',
    'This device already has a claim for that action.'
  ),
  model: t('Kód patrí inému modelu.', 'This ID belongs to another model.'),
  limit: t(
    'Denník je plný. Uložte si CSV a začnite novú ukážku.',
    'Journal full. Save a CSV and start a new demo.'
  ),
  minimum: t('Minimum ukážkovej výplaty je 50 €.', 'The demo payout minimum is €50.'),
  stale: t(
    'Iná karta zmenila údaje. Pred potvrdením načítajte zmeny.',
    'Another tab changed these records. Load the changes before confirming.'
  ),
  invalid: t(
    'Uložené údaje sa nedajú prečítať. Vidíte pôvodné vzorové prípady.',
    'Saved records are unreadable. Showing the initial sample cases.'
  ),
  storage: t(
    'Úložisko odmietlo zápis. Žiadne zmeny sa neuložili.',
    'Browser storage refused the write. No changes were saved.'
  ),
  volatile: t(
    'Úložisko nie je dostupné. Zmeny vydržia iba do obnovenia stránky.',
    'Storage unavailable. Changes last only until the page reloads.'
  ),
  fallback: t(
    'Operáciu sa nepodarilo dokončiť. Skontrolujte výber.',
    'Could not complete the action. Check the selection.'
  ),
};

const roles = [
  ['partner', 'file'],
  ['review', 'review'],
  ['cash', 'batch'],
  ['audit', 'log'],
];
export const stages = ['waiting', 'approved', 'paid', 'rejected'];
const options = (keys) => keys.map((k) => `<option value="${k}">${names[k]}</option>`).join('');
const closeButton = () =>
  `<button type="button" class="dismiss" aria-label="${t('Zatvoriť', 'Close')}">${icon('dismiss', 20)}</button>`;
export const status = (s) => `<span class="state ${s}">${names[s]}</span>`;
const title = (id, value) =>
  `<div class="dialog-top"><h2 id="${id}" tabindex="-1">${value}</h2>${closeButton()}</div>`;

export function shell() {
  return `
<header>
  <div class="brand">
    <svg viewBox="0 0 42 38" width="32" aria-hidden="true"><path fill="#c6ef80" d="M1 37V14L12 1l9 10 9-10 11 13v23H31V17L21 29 11 17v20Z"/></svg>
    Montio
  </div>
  <span class="flag">DEMO</span>
  <nav aria-label="${t('Časti programu', 'Workspace')}">
    ${roles.map(([role, glyph]) => `<button data-role="${role}">${icon(glyph)}${names[role]}</button>`).join('')}
  </nav>
  <button class="network" id="network"></button>
</header>
<div id="inside">
  <div class="title">
    <div><p>Teplomont Demo</p><h1 tabindex="-1"></h1></div>
    <button id="new" class="primary">${icon('add', 20)}${t('Nová žiadosť', 'New claim')}</button>
    <button id="go-paid" hidden>${icon('batch')}${t('Prehľad výplat', 'Payout history')}</button>
  </div>
  <div class="metrics" role="group" aria-label="${t('Žiadosti podľa stavu', 'Claims by status')}"></div>
  <div class="warning" id="warning" hidden>
    <p role="alert"></p>
    <button id="refresh" hidden>${icon('refresh')}${t('Načítať zmeny', 'Load changes')}</button>
  </div>
  <div id="workspace">
    <section class="queue" aria-labelledby="queue-heading">
      <div class="section-top">
        <h2 id="queue-heading" tabindex="-1"></h2>
        <button id="export" title="${t('Stiahnuť prehľad', 'Download report')}">${icon('download')} CSV</button>
      </div>
      <p id="feedback" role="status"></p>
      <div class="controls">
        <label id="find">${icon('search')}<input type="search" id="query" maxlength="60" autocomplete="off" spellcheck="false"
          placeholder="${t('Kód, model, žiadosť', 'Device, model or ID')}"
          aria-label="${t('Hľadať v ukážkových žiadostiach', 'Search sample claims')}"></label>
        <select id="filter" aria-label="${t('Stav žiadosti', 'Claim status')}">
          <option value="all">${t('Všetky stavy', 'All statuses')}</option>${options(stages)}
        </select>
        <select id="activity" hidden aria-label="${t('Typ udalosti', 'Event type')}">
          <option value="all">${t('Všetky udalosti', 'All events')}</option>${options(['file', 'approve', 'reject', 'pay'])}
        </select>
      </div>
      <div id="bulk" hidden></div>
      <div id="rows"></div>
      <div class="pager">
        <p id="matches" role="status"></p>
        <div id="pages" hidden>
          <button id="previous" aria-label="${t('Predošlá strana', 'Previous page')}">${icon('back')}</button>
          <button id="next" aria-label="${t('Nasledujúca strana', 'Next page')}">${icon('next')}</button>
        </div>
      </div>
      <section id="breakdown" hidden></section>
    </section>
    <aside id="detail" aria-labelledby="detail-heading"></aside>
  </div>
  <footer>
    <div><span id="sync" role="status"></span> <button id="retry" hidden>${icon('refresh')}${t('Overiť znovu', 'Check again')}</button></div>
    <div><button id="all-csv">${icon('download')}${t('Všetky žiadosti', 'All claims')} · CSV</button>
    <button id="reset">${t('Nová ukážka', 'New demo')}</button></div>
  </footer>
  <p class="fine">${t('Pracujete s vymyslenými prípadmi. Simulované výplaty neposielajú peniaze. Prehliadač uchováva priebeh a server po pripojení skontroluje operácie.', 'These are fictional cases. Simulated payouts send no money. This browser keeps your progress and the server checks the operations when connected.')}</p>
</div>

<dialog id="entry" aria-labelledby="claim-title">
  <form id="claim">
    ${title('claim-title', t('Žiadosť o odmenu', 'Claim a reward'))}
    <p class="hint">${t('Vyberte ukážkový kód. Pri známom zariadení sa model doplní automaticky.', 'Choose a sample device ID. Known devices fill in their model automatically.')}</p>
    <label>${t('Kód zariadenia', 'Device ID')}<select id="serial"></select></label>
    <label>${t('Model', 'Model')}<select id="model">${products.map((p, i) => `<option value="${i}">${p.name}</option>`).join('')}</select></label>
    <label>${t('Úkon', 'Activity')}<select id="kind">${options(['start', 'sale'])}</select></label>
    <div id="sample">
      <div id="sample-art"></div>
      <div><p>${t('Odmena', 'Reward')}</p><strong id="rate"></strong></div>
    </div>
    <p id="linked" role="status"></p>
    <p id="error" class="error" role="alert"></p>
    <button id="refresh-draft" class="text" type="button" hidden>${icon('refresh')}${t('Obnoviť údaje a zachovať formulár', 'Reload and keep this draft')}</button>
    <div class="actions">
      <button type="button" class="dismiss">${t('Späť', 'Back')}</button>
      <button class="primary" type="submit">${t('Uložiť žiadosť', 'Submit claim')}${icon('next')}</button>
    </div>
  </form>
</dialog>
<dialog id="decision" aria-labelledby="decision-title">
  ${title('decision-title', '')}
  <p id="decision-summary"></p>
  <div id="decision-lines" tabindex="0" role="region" aria-labelledby="decision-title"></div>
  <div id="balances"></div>
  <p class="error" role="alert"></p>
  <div class="actions">
    <button class="dismiss">${t('Upraviť výber', 'Edit selection')}</button>
    <button id="confirm" class="primary"></button>
  </div>
</dialog>
<dialog id="restart" aria-labelledby="restart-title">
  ${title('restart-title', t('Začať odznova?', 'Start over?'))}
  <p>${t('Pôvodné ukážkové prípady nahradia zmeny v tomto prehliadači. Pred potvrdením si môžete stiahnuť CSV.', 'The original sample cases will replace changes in this browser. You can save the CSV before confirming.')}</p>
  <p class="error" role="alert"></p>
  <div class="actions">
    <button class="dismiss">${t('Späť', 'Back')}</button>
    <button id="backup">${icon('download')} CSV</button>
    <button id="yes" class="primary">${t('Obnoviť', 'Reset demo')}</button>
  </div>
</dialog>
<section id="paper"></section>`;
}

export function metrics(book, values, active) {
  return stages
    .map((stage) => {
      const count = book.claims.filter((c) => c.status === stage).length;
      return `<button class="metric ${stage}" data-filter="${stage}" aria-pressed="${active === stage}">
      <span>${stage === 'approved' ? t('Na výplatu', 'Available') : names[stage]} <em>(${count})</em></span>
      <strong>${euro(values[stage])}</strong>
    </button>`;
    })
    .join('');
}

function sortHeading(key, label, sort, order, cls = '') {
  const active = sort === key;
  const direction = order === 1 ? 'ascending' : 'descending';
  return `<th role="columnheader" scope="col" class="${cls}" ${active ? 'aria-sort="' + direction + '"' : ''}>
    <button data-sort="${key}">${label}${icon(active ? (order === 1 ? 'up' : 'down') : 'sort', 14)}</button>
  </th>`;
}

export function claimsTable(rows, state) {
  const { role, selected, focused, sort, order } = state;
  const multi = role === 'review' || role === 'cash';
  return `<table class="cases ${multi ? 'multi' : ''}" aria-labelledby="queue-heading" role="table">
    <thead role="rowgroup"><tr role="row">
      ${multi ? `<th role="columnheader" scope="col" class="pick"><label><input id="select-page" type="checkbox" aria-label="${t('Vybrať celú stranu', 'Select this page')}"></label></th>` : ''}
      ${sortHeading('id', t('Žiadosť', 'Claim'), sort, order, 'identity')}
      <th role="columnheader" scope="col" class="activity">${t('Úkon', 'Activity')}</th>
      <th role="columnheader" scope="col" class="stage">${t('Stav', 'Status')}</th>
      ${sortHeading('amount', t('Odmena', 'Reward'), sort, order, 'amount')}
    </tr></thead>
    <tbody role="rowgroup">${rows
      .map(
        (c) => `<tr role="row" data-row="${c.id}" class="${focused === c.id ? 'current' : ''}">
      ${multi ? `<td role="cell" class="pick"><label><input type="checkbox" name="${role === 'cash' ? 'payment' : 'review'}" value="${c.id}" aria-label="${t('Vybrať žiadosť', 'Select claim')} ${ref(c.id)}" ${selected.has(c.id) ? 'checked' : ''}></label></td>` : ''}
      <th scope="row" role="rowheader" class="identity">
        <button data-see="${c.id}" aria-current="${focused === c.id}" aria-controls="detail">
          <span>${products[c.model].name}</span>
          <small>${ref(c.id)} · MX-${c.serial}</small>
        </button>
      </th>
      <td class="activity" role="cell">${names[c.kind]}</td>
      <td class="stage" role="cell">${status(c.status)}</td>
      <td class="amount" role="cell">${euro(c.amount)}</td>
    </tr>`
      )
      .join('')}</tbody>
  </table>`;
}

const delta = (value) => (value === 0 ? '—' : (value > 0 ? '+' : '−') + euro(Math.abs(value)));
export function journalTable(rows, state) {
  return `<table class="journal" aria-labelledby="queue-heading" role="table">
    <thead role="rowgroup"><tr role="row">
      ${sortHeading('id', t('Udalosť', 'Event'), state.sort, state.order, 'identity')}
      <th scope="col" role="columnheader" class="activity">${t('Doklad', 'Reference')}</th>
      <th scope="col" role="columnheader" class="change">${t('Zmena', 'Change')}</th>
      <th scope="col" role="columnheader" class="amount">${t('Zostatok', 'Available')}</th>
    </tr></thead>
    <tbody role="rowgroup">${rows
      .map(
        (
          entry
        ) => `<tr role="row" data-row="${entry.number}" class="${entry.number === state.focused ? 'current' : ''}">
      <th scope="row" role="rowheader" class="identity">
        <button data-event="${entry.number}" aria-controls="detail" aria-current="${entry.number === state.focused}">
          <span>${names[entry.action]}</span><small>${ref(entry.number)}</small>
        </button>
      </th>
      <td role="cell" class="activity">${entry.payout ? payoutRef(entry.payout) : ref(entry.ids[0])}</td>
      <td role="cell" class="change">${delta(entry.delta)}</td>
      <td role="cell" class="amount">${euro(entry.after)}</td>
    </tr>`
      )
      .join('')}</tbody>
  </table>`;
}

export function toolbar(cases, role, visibleCount) {
  const total = cases.reduce((sum, c) => sum + c.amount, 0);
  const review = role === 'review';
  const unavailable = !cases.length || (!review && total < minimum);
  const label = review
    ? t('Rozhodnúť o výbere', 'Review selection')
    : t('Pripraviť výplatu', 'Prepare payout');
  const short = total > 0 && total < minimum && !review;
  return `<div class="bulk-title">
      <strong>${cases.length ? t('Vo výbere', 'Selected') + ' ' + cases.length + ' · ' + euro(total) : label}</strong>
      <small>${
        review
          ? t('Vyberte žiadosti na spoločné rozhodnutie.', 'Select claims to review together.')
          : short
            ? t('Do minima chýba ', 'Short of the minimum by ') + euro(minimum - total)
            : t('Minimum na výplatu ', 'Minimum payout ') + euro(minimum)
      }</small>
      ${cases.length > visibleCount ? `<small class="attention">${t('Mimo tejto strany', 'Off this page')} · ${cases.length - visibleCount}</small>` : ''}
    </div>
    <div class="bulk-actions">
      ${cases.length ? `<button id="clear" class="text">${t('Zrušiť výber', 'Clear')}</button>` : ''}
      ${review ? `<button data-action="reject" class="reject" ${unavailable ? 'disabled' : ''}>${t('Zamietnuť', 'Reject')}</button>` : ''}
      <button data-action="${review ? 'approve' : 'pay'}" class="primary" ${review ? '' : 'id="pay"'} ${unavailable ? 'disabled' : ''}>
        ${review ? t('Schváliť', 'Approve') : t('Skontrolovať', 'Review')} ${icon('next')}
      </button>
    </div>`;
}

const returnButton = () =>
  `<button id="return" class="text">${icon('back')}${t('Späť na zoznam', 'Back to list')}</button>`;
const detailTitle = (label) => `<h2 id="detail-heading" tabindex="-1">${label}</h2>`;

export function noSelection(role, filtered) {
  const hint = filtered
    ? t('Skúste iný kód alebo zrušte filter.', 'Try another ID or clear the filter.')
    : role === 'cash'
      ? t(
          'Najprv schváľte žiadosť v časti Kontrola.',
          'Approve a claim in Review to make it available here.'
        )
      : t(
          'Nové žiadosti podáva partner v časti Žiadosti.',
          'New claims can be filed under Claims.'
        );
  return `${detailTitle(t('Zoznam je prázdny', 'Nothing to show'))}<p>${hint}</p>`;
}

export function detailClaim(book, journal, claim, role, entry) {
  const device = linked(book, claim.serial);
  const trail = journal.filter((event) => event.ids.includes(claim.id));
  const links = ['sale', 'start']
    .map((kind) => {
      const current = device[kind];
      const canFile = !current || current.status === 'rejected';
      return `<div class="link-line">
      <div>
        <strong>${names[kind]}</strong>
        ${current ? `<small>${ref(current.id)} · ${names[current.status]}</small>` : `<small>${t('Bez žiadosti', 'Unclaimed')}</small>`}
      </div>
      ${
        canFile && role === 'partner'
          ? `<button class="text" data-create="${kind}" data-device="${claim.serial}" aria-label="${current ? t('Podať znovu', 'Reapply') : t('Požiadať', 'Claim')} · ${names[kind]}">
          ${current ? t('Podať znovu', 'Reapply') : t('Požiadať', 'Claim')}${icon('add', 15)}
        </button>`
          : current && current.id !== claim.id
            ? `<button class="text" data-jump="${current.id}">${ref(current.id)}${icon('view', 15)}</button>`
            : `<b>${euro(products[claim.model][kind])}</b>`
      }
    </div>`;
    })
    .join('');
  return `
    <div class="side-head">${detailTitle(entry ? names[entry.action] + ' ' + ref(entry.number) : t('Karta zariadenia', 'Device record'))}
      ${entry ? `<p>${t('Žiadosť', 'Claim')} ${ref(claim.id)} · ${euro(entry.amount)}</p>` : ''}
    </div>
    <div class="model-art">${deviceArt(claim.model)}</div>
    <div class="model-name"><h3>${products[claim.model].name}</h3><span>MX-${claim.serial}</span></div>
    ${entry ? `<p class="side-label">${t('Aktuálny stav zariadenia', 'Current device status')}</p>` : ''}
    <div class="pair">${links}</div>
    <h3 class="timeline-label">${t('Priebeh žiadosti', 'Claim history')} ${ref(claim.id)}</h3>
    <ol class="timeline">${trail
      .map(
        (e) => `<li>
      <span>${ref(e.number)}</span>${names[e.action]}
      ${e.payout ? `<button data-statement="${e.payout}" class="text">${payoutRef(e.payout)}${icon('view', 14)}</button>` : ''}
    </li>`
      )
      .join('')}</ol>
    ${entry ? `<button class="text" data-jump="${claim.id}">${t('Otvoriť žiadosť', 'Open claim')} ${icon('view', 15)}</button>` : ''}
    ${returnButton()}`;
}

function balances(before, after) {
  return `<dl class="balances">
    <div><dt>${t('Zostatok pred', 'Available before')}</dt><dd>${euro(before)}</dd></div>
    <div><dt>${t('Zostatok po', 'Available after')}</dt><dd>${euro(after)}</dd></div>
  </dl>`;
}

export function detailStatement(statement) {
  return `
    <div class="side-head">
      ${detailTitle(t('Výplata ', 'Payout ') + payoutRef(statement.payout))}
      <p>${t('Simulácia', 'Simulation')} · ${t('Udalosť', 'Event')} ${ref(statement.event)}</p>
    </div>
    <strong class="statement-total">${euro(statement.total)}</strong>
    ${balances(statement.before, statement.after)}
    <h3 class="timeline-label">${t('Položky výplaty', 'Payout items')} · ${statement.items.length}</h3>
    <ul class="items">${statement.items
      .map(
        ({ claim: c, approvedAt }) => `<li>
      <button class="text" data-jump="${c.id}">${ref(c.id)} · ${products[c.model].name}${icon('view', 14)}</button>
      <b>${euro(c.amount)}</b>
      <small>MX-${c.serial} · ${names[c.kind]} · ${t('Schválenie', 'Approved at')} ${ref(approvedAt)}</small>
    </li>`
      )
      .join('')}</ul>
    <div class="statement-actions">
      <button id="print">${icon('print')}${t('Tlačiť', 'Print')}</button>
      <button id="batch-csv">${icon('download')} CSV</button>
    </div>
    <p class="fine">${t('Ukážkový výpis bez prevodu peňazí.', 'Sample statement. No funds transferred.')}</p>
    ${returnButton()}`;
}

export const decisions = {
  approve: t('Schváliť výber', 'Approve selection'),
  reject: t('Zamietnuť výber', 'Reject selection'),
  pay: t('Simulovať výplatu', 'Simulate payout'),
};

export function confirmation(view) {
  const { action, claims, total, before, after } = view;
  return {
    title: action === 'pay' ? t('Kontrola výplaty', 'Check payout') : names[action],
    summary: t('Počet žiadostí ', 'Claims ') + claims.length + ' · ' + euro(total),
    rows: `<ul class="items">${claims
      .map(
        (c) => `<li>
      <strong>${ref(c.id)} · ${products[c.model].name}</strong>
      <b>${euro(c.amount)}</b>
      <small>MX-${c.serial} · ${names[c.kind]}</small>
    </li>`
      )
      .join('')}</ul>`,
    totals:
      balances(before, after) +
      `<p class="hint">${
        action === 'pay'
          ? t(
              'Ukážka vytvorí výpis bez skutočného prevodu.',
              'The demo creates a statement without transferring money.'
            )
          : action === 'reject'
            ? t(
                'Žiadosti zostanú v denníku. Partner môže požiadať znova.',
                'Claims stay in the journal. The partner may submit another claim.'
              )
            : t(
                'Schválené položky budú dostupné na výplatu.',
                'Approved items become available for payout.'
              )
      }</p>`,
  };
}

export function payoutSummary(report) {
  const { count, total, sale, start } = report;
  const share = total ? (sale.total / total) * 100 : 0;
  return `<h3>${t('Výplaty podľa úkonu', 'Payouts by activity')}</h3>
    <p>${t('Celé výplaty vo filtri', 'Matching payouts in full')} · ${count}</p>
    <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
      <rect width="100" height="8" fill="#466992"/>
      <rect width="${share}" height="8" fill="#07644b"/>
    </svg>
    <dl>
      <div><dt>${names.sale} <span>(${sale.count})</span></dt><dd>${euro(sale.total)}</dd></div>
      <div><dt>${names.start} <span>(${start.count})</span></dt><dd>${euro(start.total)}</dd></div>
      <div><dt>${t('Spolu', 'Total')}</dt><dd>${euro(total)}</dd></div>
    </dl>`;
}

export function paper(statement) {
  return `<div class="paper-top"><strong>Montio</strong><span>Teplomont Demo · ${t('Cvičný výpis', 'Practice statement')}</span></div>
    <h2>${t('Výplata odmien', 'Rewards payout')} ${payoutRef(statement.payout)}</h2>
    <p>${t('Udalosť', 'Event')} ${ref(statement.event)} · ${t('Počet položiek', 'Items')} ${statement.items.length}</p>
    ${balances(statement.before, statement.after)}
    <table>
      <thead>
      ${statement.items.length > 14 ? `<tr><th colspan="5" class="carry">Montio · ${t('Ukážková výplata', 'Demo payout')} ${payoutRef(statement.payout)} · ${t('Udalosť', 'Event')} ${ref(statement.event)}</th></tr>` : ''}
      <tr>
        <th>${t('Žiadosť', 'Claim')}</th><th>${t('Zariadenie', 'Device')}</th><th>${t('Úkon', 'Activity')}</th>
        <th>${t('Schválenie', 'Approval')}</th><th class="amount">${t('Suma', 'Amount')}</th>
      </tr></thead>
      <tbody>${statement.items
        .map(
          ({ claim: c, approvedAt }) => `<tr>
        <td>${ref(c.id)}</td><td>${products[c.model].name} · MX-${c.serial}</td>
        <td>${names[c.kind]}</td><td>${ref(approvedAt)}</td><td class="amount">${euro(c.amount)}</td>
      </tr>`
        )
        .join('')}</tbody>
    </table>
    <div class="print-total"><strong>${t('Spolu', 'Total')} ${euro(statement.total)}</strong>
      <p>${t('Vymyslené údaje. V ukážke sa neposielajú peniaze.', 'Fictional data. No funds transferred.')}</p>
    </div>`;
}
