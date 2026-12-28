// Draws the receipt and the sections below it from the results of sql/queries.
import { columnChart, dotChart } from './charts.js';
import { h, table } from './dom.js';
import {
  count, formatAxisMoney, formatDay, formatMoney, formatNumber, formatPeriod, formatShare,
} from './format.js';

const DEFAULT_QUERY = `-- The days you spent the most G1C
SELECT bought_on, SUM(g1c_out) AS g1c_spent
FROM purchases
GROUP BY bought_on
ORDER BY g1c_spent DESC
LIMIT 5;`;

// The files behind each part of the page, as listed in the SQL section.
const SQL_BEHIND = [
  ['Receipt', ['queries/totals', 'queries/list_price_estimate']],
  ['Spending over time', ['queries/spending_over_time']],
  ['What 1,000 G1C cost you', ['queries/g1c_price_history']],
  ['Packs you bought', ['queries/pack_prices']],
  ['Where it went', ['queries/item_costs', 'queries/item_packs']],
  ['How you paid', ['queries/payment_methods']],
  ['Year by year', ['queries/by_year']],
  ['All purchases', ['queries/all_purchases']],
  ['Which pack paid for which item', ['views/g1c_used']],
  ['Basic US price of G1C', ['views/g1c_list_price']],
  ['Exchange rates', ['views/exchange_rates']],
  ['Adding purchases and skipping repeats', ['import/add_names', 'import/find_repeats', 'import/add_purchases']],
  ['Tables', ['schema']],
];

// A US dollar went from 80 to 100 G1C on this day. The rates are in views/g1c_list_price.sql.
const G1C_CHANGE = { date: '2018-07-09', label: 'Jul 2018' };

// A list with more items than this gets a search box.
const SEARCH_FROM = 10;

const resizeObserver = new ResizeObserver((entries) => entries.forEach((entry) => entry.target.redraw?.()));

// Without a single payment, all money shown is estimated.
const onlyItems = (totals) => totals.items > 0 && totals.topups + totals.cash_items === 0;
const CHECKOUT_PAGE = 'https://www.gamersfirst.com/purchase-history/apb';
const converted = (currency) => (currency === 'USD' ? '' : `, converted to ${currency} at the average rate of each year`);

export function renderReceipt(host, { totals, estimate, currency }) {
  const line = (label, value, className = '') =>
    h('div', { className: `line ${className}` }, h('dt', {}, label), h('dd', {}, value));
  const leftOver = totals.g1c_bought - totals.g1c_spent + estimate.g1c;
  const isEstimate = onlyItems(totals);

  // Advice is left out of the saved picture.
  const advice = (...content) => h('span', { className: 'advice' }, content);
  let note = [advice('If G1C left over does not match your balance, some pages may be missing.')];
  if (isEstimate) {
    note = [
      `Estimated at the basic US price: 80 G1C per $1 before July 9, 2018, and 100 since${converted(currency)}. `,
      advice('Paste your ',
        h('a', { href: CHECKOUT_PAGE, target: '_blank', rel: 'noopener noreferrer' }, 'Checkout G1C rows'),
        ' to see what you really paid.'),
    ];
  } else if (estimate.g1c > 0) {
    note = [`The total only counts the Checkout G1C rows you pasted. They do not cover ${formatNumber(estimate.g1c)} of the G1C you spent. `
      + `If you bought that too, it cost about ${formatMoney(estimate.cents, currency)} more at the basic US price${converted(currency)}.`];
  }

  host.replaceChildren(...[
    h('p', { className: 'receipt-title' }, isEstimate ? 'Estimated total' : 'Total spent'),
    h('p', { className: 'total', id: 'total' }, isEstimate
      ? formatMoney(estimate.cents, currency)
      : formatMoney(totals.spent_cents, currency)),
    h('p', { className: 'receipt-dates' }, totals.first_day
      ? `${formatDay(totals.first_day)} to ${formatDay(totals.last_day)}`
      : 'Paste your purchases to start'),
    h('dl', {},
      !isEstimate && line(count(totals.topups, 'G1C top-up'), formatMoney(totals.topup_cents, currency)),
      totals.cash_items > 0
        && line(`${count(totals.cash_items, 'item')} paid with money`, formatMoney(totals.cash_cents, currency)),
      !isEstimate && line('G1C bought', formatNumber(totals.g1c_bought), 'rule'),
      line(`G1C spent on ${count(totals.items, 'item')}`, formatNumber(totals.g1c_spent)),
      !isEstimate && estimate.g1c > 0 && line('G1C with no top-up here', formatNumber(estimate.g1c)),
      !isEstimate && line('G1C left over', formatNumber(leftOver)),
      !isEstimate && line('Average price of 1,000 G1C',
        totals.cents_per_1000 === null ? '–' : formatMoney(totals.cents_per_1000, currency), 'rule')),
    totals.first_day && h('p', { className: 'receipt-note' }, note),
  ].filter(Boolean));
}

function details(summary, content) {
  return h('details', {}, h('summary', {}, summary), content);
}

function section({ title, intro, body, extra, wide }) {
  return h('section', { className: wide ? 'panel wide' : 'panel' },
    h('h2', {}, title),
    intro && h('p', { className: 'intro' }, intro),
    body,
    extra && h('div', { className: 'more' }, extra));
}

function chartHost(draw) {
  const host = h('div', { className: 'chart' });
  let drawnWidth = 0;
  host.redraw = () => {
    if (host.clientWidth && host.clientWidth !== drawnWidth) {
      drawnWidth = host.clientWidth;
      draw(host);
    }
  };
  resizeObserver.observe(host);
  return host;
}

function spendingSection({ ledger, money, axisMoney, view, redraw }) {
  const months = ledger.query('spending_over_time', { unit: 'month' });
  if (!months.length) return null;
  const unit = view.unit ?? (months.length > 36 ? 'year' : 'month');
  const rows = unit === 'month' ? months : ledger.query('spending_over_time', { unit });

  const choice = (value, label) => h('button', {
    type: 'button',
    'aria-pressed': String(unit === value),
    onclick: () => { view.unit = value; redraw(`unit-${value}`); },
    id: `unit-${value}`,
  }, label);

  return section({
    title: 'Spending over time',
    body: [
      h('div', { className: 'toggle', role: 'group', 'aria-label': 'Group by' }, choice('month', 'Month'), choice('year', 'Year')),
      chartHost((host) => columnChart(host, rows.map((row) => ({
        value: row.spent_cents,
        axisLabel: formatPeriod(row.starts_on, unit, 'short'),
        tooltip: [money(row.spent_cents), formatPeriod(row.starts_on, unit), count(row.payments, 'payment')],
      })), { label: `Money spent per ${unit}. The table below has the same numbers.`, formatTick: axisMoney, formatValue: money })),
    ],
    extra: details('Table', table([
      { label: unit === 'year' ? 'Year' : 'Month', value: (row) => formatPeriod(row.starts_on, unit) },
      { label: 'Payments', number: true, value: (row) => formatNumber(row.payments) },
      { label: 'Spent', number: true, value: (row) => money(row.spent_cents) },
      { label: 'Total so far', number: true, value: (row) => money(row.running_cents) },
    ], rows.toReversed())),
  });
}

function priceSection({ ledger, money, axisMoney, totals }) {
  const rows = ledger.query('g1c_price_history');
  if (!rows.length) return null;
  const showChange = rows[0].bought_on < G1C_CHANGE.date && rows.at(-1).bought_on >= G1C_CHANGE.date;
  const signed = (cents) => (cents === null || Math.round(cents) === 0 ? '–' : `${cents > 0 ? '+' : '−'}${money(Math.abs(cents))}`);
  return section({
    title: 'What 1,000 G1C cost you',
    intro: `Each dot is one top-up. Lower is better value. The dashed line is your average, ${money(totals.cents_per_1000)}.${
      showChange ? ' On July 9, 2018, a US dollar went from 80 to 100 G1C.' : ''}`,
    body: chartHost((host) => dotChart(host, rows.map((row) => ({
      date: row.bought_on,
      value: row.cents_per_1000,
      tooltip: [`${money(row.cents_per_1000)} per 1,000`, `${formatNumber(row.g1c_in)} G1C for ${money(row.price_cents)}`, formatDay(row.bought_on)],
    })), {
      label: 'Price of 1,000 G1C for each top-up. The table below has the same numbers.',
      formatTick: axisMoney,
      average: totals.cents_per_1000,
      event: showChange ? G1C_CHANGE : undefined,
    })),
    extra: details('Table', table([
      { label: 'Date', value: (row) => formatDay(row.bought_on) },
      { label: 'G1C', number: true, value: (row) => formatNumber(row.g1c_in) },
      { label: 'Price', number: true, value: (row) => money(row.price_cents) },
      { label: 'Per 1,000', number: true, value: (row) => money(row.cents_per_1000) },
      { label: 'Change', number: true, value: (row) => signed(row.change_cents) },
    ], rows.toReversed())),
  });
}

function packSection({ ledger, money }) {
  const rows = ledger.query('pack_prices');
  if (!rows.length) return null;
  return section({
    title: 'Packs you bought, best value first',
    intro: 'A pack is listed once for each price you paid.',
    body: table([
      { label: 'Pack', value: (row) => `${formatNumber(row.g1c_in)} G1C` },
      { label: 'Price', number: true, value: (row) => money(row.price_cents) },
      { label: 'Per 1,000', number: true, value: (row) => money(row.cents_per_1000) },
      { label: 'Bought', number: true, value: (row) => `${formatNumber(row.times_bought)}×` },
      { label: 'Last bought', value: (row) => formatDay(row.last_bought) },
    ], rows),
  });
}

function methodSection({ ledger, money }) {
  const rows = ledger.query('payment_methods');
  if (!rows.length) return null;
  return section({
    title: 'How you paid',
    body: table([
      { label: 'Method', value: (row) => row.method },
      { label: 'Payments', number: true, value: (row) => formatNumber(row.payments) },
      { label: 'Spent', number: true, value: (row) => money(row.spent_cents) },
      { label: 'Share', number: true, value: (row) => formatShare(row.share ?? 0) },
    ], rows),
  });
}

const unbroken = (text) => text.replaceAll(' ', '\u00a0');

function itemSearch({ ledger, money, currency, view, showItems }) {
  const found = h('p', { className: 'small', role: 'status' });
  const items = h('div');
  const search = (text) => {
    view.itemSearch = text;
    const rows = ledger.query('item_costs', { currency, search: text.trim() });
    items.replaceChildren(rows.length ? showItems(rows) : '');
    if (!text.trim()) found.textContent = '';
    else if (!rows.length) found.textContent = 'No items found.';
    else {
      const [{ found_g1c: g1c, found_cents: cents, found_estimates: estimates }] = rows;
      found.textContent = [
        count(rows.length, 'item'),
        `${formatNumber(g1c)} G1C`,
        cents !== null && `${estimates ? '~' : ''}${money(cents)}`,
      ].filter(Boolean).join(', ');
    }
  };
  const input = h('input', {
    type: 'search', id: 'item-search', autocomplete: 'off', spellcheck: false, value: view.itemSearch ?? '',
    oninput: (event) => search(event.target.value),
  });
  search(input.value);
  return h('div', { className: 'search' }, h('label', { htmlFor: 'item-search' }, 'Find an item'), input, found, items);
}

function itemSection({ ledger, money, totals, currency, view }) {
  const rows = ledger.query('item_costs', { currency });
  if (!rows.length) return null;
  const packs = ledger.query('item_packs');
  const cost = (row) => {
    if (row.value_cents !== null) return money(row.value_cents);
    return row.estimated_cents === null ? '–' : `~${money(row.estimated_cents)}`;
  };
  let intro = 'Cost uses up your oldest G1C first, at the price you paid for it.';
  if (onlyItems(totals)) {
    intro = 'Costs are estimated at the basic US price of G1C on the day you bought the item.';
  } else if (rows.some((row) => row.estimated_cents !== null)) {
    intro += ' A ~ means your top-ups do not cover the item, so it shows the basic US price.';
  }
  const columns = [
    { label: 'Item', value: (row) => row.item },
    { label: 'Bought', number: true, value: (row) => `${formatNumber(row.times_bought)}×` },
    { label: 'G1C', number: true, value: (row) => formatNumber(row.g1c_spent) },
    { label: 'Cost', number: true, value: cost },
  ];
  return section({
    title: 'Where it went',
    intro,
    body: rows.length > SEARCH_FROM
      ? itemSearch({ ledger, money, currency, view, showItems: (found) => table(columns, found) })
      : table(columns, rows),
    extra: packs.length > 0 && details('Which packs paid', table([
      { label: 'Item', value: (row) => row.item },
      { label: 'Bought', value: (row) => unbroken(formatDay(row.bought_on)) },
      { label: 'Pack', value: (row) => `${unbroken(`${formatNumber(row.pack_g1c)} G1C`)}, ${unbroken(formatDay(row.pack_bought_on))}` },
      { label: 'G1C used', number: true, value: (row) => formatNumber(row.g1c) },
      { label: 'Cost', number: true, value: (row) => money(row.cost_cents) },
    ], packs)),
  });
}

function yearSection({ ledger, money, totals, currency }) {
  const rows = ledger.query('by_year', { currency });
  const isEstimate = onlyItems(totals);
  const hasEstimate = rows.some((row) => row.estimated_cents > 0);
  return section({
    title: 'Year by year',
    intro: hasEstimate && (isEstimate
      ? 'Spending is estimated at the basic US price of G1C on the day you bought each item.'
      : 'Not covered is the basic US price of the G1C that your top-ups do not cover.'),
    body: table([
      { label: 'Year', value: (row) => row.year },
      !isEstimate && { label: 'Spent', number: true, value: (row) => money(row.spent_cents) },
      hasEstimate && {
        label: isEstimate ? 'Spent' : 'Not covered',
        number: true,
        value: (row) => (row.estimated_cents > 0 ? `~${money(row.estimated_cents)}` : '–'),
      },
      !isEstimate && { label: 'G1C bought', number: true, value: (row) => formatNumber(row.g1c_bought) },
      { label: 'G1C spent', number: true, value: (row) => formatNumber(row.g1c_spent) },
    ].filter(Boolean), rows),
  });
}

function sqlSection({ ledger, sql, view, actions }) {
  const input = h('textarea', { id: 'query', rows: 7, spellcheck: false, value: view.query ?? DEFAULT_QUERY });
  const output = h('div', { className: 'query-result', 'aria-live': 'polite' });
  const run = () => {
    view.query = input.value;
    try {
      const { columns, values, hasMore } = ledger.runOnCopy(input.value);
      output.replaceChildren(
        columns.length
          ? table(columns.map((label, i) => ({ label, number: typeof values[0]?.[i] === 'number', value: (row) => String(row[i] ?? 'NULL') })), values)
          : h('p', {}, 'The query ran but returned no columns.'),
        hasMore ? h('p', { className: 'small' }, `Showing the first ${values.length} rows.`) : '',
      );
    } catch (error) {
      output.replaceChildren(h('p', { className: 'problem' }, `SQLite says: ${error.message}`));
    }
  };
  return h('details', {
    className: 'panel wide', open: view.sqlOpen ?? false, ontoggle: (event) => { view.sqlOpen = event.target.open; },
  },
  h('summary', {}, h('h2', {}, 'The SQL behind this page')),
  h('p', { className: 'intro' }, 'Every number above comes from SQL that runs in your browser. You can read it, or write your own.'),
  h('div', { className: 'more' }, SQL_BEHIND.map(([title, names]) =>
    details(title, h('pre', { tabIndex: 0 }, names.map((name) => sql[name].trim()).join('\n\n'))))),
  h('h3', {}, 'Ask your own question'),
  h('p', { className: 'intro' }, 'Runs on a copy, so you cannot break your receipt. Tables: purchases, items, payment_methods, imports, g1c_used, g1c_list_price, exchange_rates.'),
  h('label', { htmlFor: 'query' }, 'SQLite query'),
  input,
  h('div', { className: 'actions' },
    h('button', { type: 'button', onclick: run }, 'Run query'),
    h('button', { type: 'button', onclick: actions.downloadDatabase }, 'Download SQLite')),
  output);
}

function allSection({ ledger, actions }) {
  const rows = ledger.query('all_purchases');
  return section({
    title: 'All purchases',
    wide: true,
    intro: 'Keep the text file as a backup. Paste its contents above to load it on another device.',
    body: h('div', { className: 'actions' },
      h('button', { type: 'button', onclick: actions.downloadText }, 'Download text')),
    extra: details(`Show ${count(rows.length, 'purchase')}`, table([
      { label: 'Purchase', value: (row) => row.purchase },
      { label: 'Price', number: true, value: (row) => row.price },
      { label: 'Payment', value: (row) => row.payment },
      { label: 'Date', value: (row) => formatDay(row.date_purchased) },
    ], rows)),
  });
}

export function renderReport(host, { ledger, sql, currency, view, actions }) {
  resizeObserver.disconnect();
  host.hidden = ledger.isEmpty;
  if (ledger.isEmpty) {
    host.replaceChildren();
    return;
  }

  const context = {
    ledger,
    sql,
    view,
    actions,
    currency,
    totals: ledger.query('totals')[0],
    money: (cents) => formatMoney(cents, currency),
    axisMoney: (cents, step) => formatAxisMoney(cents, currency, step),
    redraw: (focusId) => {
      renderReport(host, { ledger, sql, currency, view, actions });
      document.getElementById(focusId)?.focus();
    },
  };
  const sections = [
    spendingSection, priceSection, packSection, itemSection, methodSection, yearSection, allSection, sqlSection,
  ].map((build) => build(context)).filter(Boolean);
  host.replaceChildren(...sections);
}
