import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CURRENCIES } from '../site/js/format.js';
import { parsePurchases } from '../site/js/parser.js';
import { newLedger, PURCHASES } from './helpers.js';

const parse = (text) => parsePurchases(text).rows;
const topUp = (g1c, price, date, method = 'PayPal') =>
  `Checkout G1C (${g1c})\t${price}\t${method}\t${date}`;
const item = (name, g1c, date) => `${name}\t${g1c} G1C\tG1 Credits\t${date}`;

const ledgerWith = (...lines) => {
  const ledger = newLedger();
  ledger.add(parse(lines.join('\n')));
  return ledger;
};
const USD = { currency: 'USD' };
const totals = (ledger) => ledger.query('totals')[0];
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test('an empty ledger totals zero', () => {
  const ledger = newLedger();
  assert.equal(ledger.isEmpty, true);
  assert.equal(totals(ledger).spent_cents, 0);
  assert.equal(totals(ledger).cents_per_1000, null);
  assert.deepEqual(ledger.query('spending_over_time', { unit: 'month' }), []);
});

test('totals match a separate count of the pasted text', () => {
  const text = PURCHASES;
  let cents = 0;
  let bought = 0;
  let spent = 0;
  for (const line of text.trim().split('\n')) {
    const [name, price] = line.split('\t');
    if (price.includes('G1C')) spent += parseInt(price.replace(',', ''), 10);
    else {
      cents += Math.round(parseFloat(price) * 100);
      bought += parseInt(name.replace(/^.*\(|,/g, ''), 10);
    }
  }
  assert.ok(cents > 0 && bought > 0 && spent > 0);

  const result = totals(ledgerWith(text));
  assert.equal(result.spent_cents, cents);
  assert.equal(result.g1c_bought, bought);
  assert.equal(result.g1c_spent, spent);
});

test('money spent directly on items counts towards the total, not the G1C price', () => {
  const result = totals(ledgerWith(topUp('1,000', '10.00', '2026-01-01'), 'Bundle\t5.00\tPayPal\t2026-01-02'));
  assert.equal(result.spent_cents, 1500);
  assert.equal(result.cash_cents, 500);
  assert.equal(result.cents_per_1000, 1000);
});

test('identical purchases in one paste all count', () => {
  const line = topUp('1,100', '12.00', '2026-01-24');
  assert.equal(totals(ledgerWith(line, line, line)).spent_cents, 3600);
});

test('pasting the same page again adds nothing', () => {
  const page = parse(PURCHASES);
  const ledger = newLedger();
  ledger.add(page);
  const before = totals(ledger);

  const second = ledger.add(page);
  assert.equal(second.added.length, 0);
  assert.equal(second.repeats.length, page.length);
  assert.equal(second.importId, null);
  assert.deepEqual(totals(ledger), before);
});

test('overlapping pages only add the new rows', () => {
  const a = topUp('500', '6.00', '2026-01-01');
  const b = topUp('500', '6.00', '2026-01-02');
  const c = topUp('500', '6.00', '2026-01-03');
  const ledger = ledgerWith(b, a);
  const result = ledger.add(parse([c, b].join('\n')));
  assert.deepEqual(result.added.map((row) => row.boughtOn), ['2026-01-03']);
  assert.deepEqual(result.repeats.map((row) => row.boughtOn), ['2026-01-02']);
  assert.equal(totals(ledger).spent_cents, 1800);
});

test('the same purchases copied from both history pages count once', () => {
  const ledger = ledgerWith(
    item('500 Joker Tickets', '80', '2026-01-02'),
    item('500 Joker Tickets', '80', '2026-01-02'),
  );
  const { added, repeats } = ledger.add(parse([
    '500 Joker Tickets\t80 G1C\t2026-01-02 23:13\tG1 Credits',
    '500 Joker Tickets\t80 G1C\t2026-01-02 23:13\tG1 Credits',
    '500 Joker Tickets\t80 G1C\t2026-01-02 09:40\tG1 Credits',
  ].join('\n')));
  assert.deepEqual([added.length, repeats.length], [1, 2]);
});

test('repeats can be added on purpose', () => {
  const line = topUp('500', '6.00', '2026-01-01');
  const ledger = ledgerWith(line, line);
  const { repeats } = ledger.add(parse(line));
  assert.equal(repeats.length, 1);
  assert.equal(ledger.add(repeats, { keepRepeats: true }).added.length, 1);
  assert.equal(totals(ledger).spent_cents, 1800);
});

test('the latest paste can be undone and pasted again', () => {
  const ledger = ledgerWith(topUp('500', '6.00', '2026-01-01'));
  const extra = parse(topUp('1,100', '12.00', '2026-01-02'));
  ledger.undo(ledger.add(extra).importId);
  assert.equal(totals(ledger).spent_cents, 600);
  assert.equal(ledger.add(extra).added.length, 1);
  assert.equal(totals(ledger).spent_cents, 1800);
});

test('a failed paste leaves the ledger unchanged and usable', () => {
  const ledger = ledgerWith(topUp('500', '6.00', '2026-01-01'));
  const [good] = parse(topUp('500', '6.00', '2026-01-02'));
  assert.throws(() => ledger.add([good, { ...good, priceCents: -1, boughtOn: '2026-01-03' }]));
  assert.equal(totals(ledger).spent_cents, 600);
  assert.equal(ledger.add([good]).added.length, 1);
});

test('months and years without purchases still appear', () => {
  const ledger = ledgerWith(topUp('500', '6.00', '2025-11-30'), topUp('1,100', '12.00', '2026-02-01'));
  const months = ledger.query('spending_over_time', { unit: 'month' });
  assert.deepEqual(months.map((row) => row.starts_on), ['2025-11-01', '2025-12-01', '2026-01-01', '2026-02-01']);
  assert.deepEqual(months.map((row) => row.spent_cents), [600, 0, 0, 1200]);
  assert.deepEqual(months.map((row) => row.running_cents), [600, 600, 600, 1800]);
  assert.deepEqual(months.map((row) => row.payments), [1, 0, 0, 1]);
  const years = ledger.query('spending_over_time', { unit: 'year' });
  assert.deepEqual(years.map((row) => row.spent_cents), [600, 1200]);
});

test('price history shows what changed between top-ups', () => {
  const rows = ledgerWith(
    topUp('1,000', '9.00', '2026-02-01'),
    topUp('1,000', '10.00', '2026-01-01'),
  ).query('g1c_price_history');
  assert.deepEqual(rows.map((row) => row.cents_per_1000), [1000, 900]);
  assert.deepEqual(rows.map((row) => row.change_cents), [null, -100]);
});

test('pack prices are ranked by value and keep price changes apart', () => {
  const rows = ledgerWith(
    topUp('1,650', '18.00', '2026-01-01'),
    topUp('1,650', '15.00', '2026-02-01'),
    topUp('1,650', '18.00', '2026-03-01'),
  ).query('pack_prices');
  assert.deepEqual(rows.map((row) => [row.value_rank, row.price_cents, row.times_bought]), [[1, 1500, 1], [2, 1800, 2]]);
  assert.equal(rows[1].last_bought, '2026-03-01');
});

test('items use up the oldest G1C first', () => {
  const ledger = ledgerWith(
    item('Split', '1,000', '2026-03-01'),
    item('First', '600', '2026-01-10'),
    topUp('1,000', '20.00', '2026-02-10'),
    topUp('1,000', '10.00', '2026-01-10'),
    'Paid in money\t5.00\tPayPal\t2026-01-01',
  );
  const cost = Object.fromEntries(ledger.query('item_costs', USD).map((row) => [row.item, row.value_cents]));
  near(cost.First, 600);
  near(cost.Split, 400 + 1200);
  assert.equal(cost['Paid in money'], 500);
  assert.deepEqual(
    ledger.query('item_packs').filter((row) => row.item === 'Split').map((row) => [row.pack_bought_on, row.g1c]),
    [['2026-02-10', 600], ['2026-01-10', 400]],
  );
});

test('items never use G1C that was bought later', () => {
  const ledger = ledgerWith(
    topUp('1,000', '10.00', '2026-01-10'),
    topUp('1,000', '20.00', '2026-02-10'),
    item('Too early', '100', '2026-01-09'),
    item('Too big', '1,500', '2026-01-11'),
    item('Later', '300', '2026-03-01'),
  );
  const cost = Object.fromEntries(ledger.query('item_costs', USD).map((row) => [row.item, row.value_cents]));
  assert.equal(cost['Too early'], null);
  assert.equal(cost['Too big'], null);
  near(cost.Later, 600);
});

test('pack costs match a step-by-step simulation', () => {
  let seed = 7;
  const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let round = 0; round < 60; round += 1) {
    const events = Array.from({ length: 40 }, (_, i) => ({
      date: `2026-0${1 + random(9)}-1${random(3)}`, isItem: random(3) > 0, g1c: 1 + random(900), cents: 1 + random(5000), name: `Item ${i}`,
    })).sort((a, b) => a.date.localeCompare(b.date) || a.isItem - b.isItem);

    const queue = [];
    const expected = {};
    for (const event of events) {
      if (!event.isItem) { queue.push({ left: event.g1c, price: event.cents / event.g1c }); continue; }
      let needed = event.g1c;
      let cost = 0;
      while (needed > 0 && queue.length) {
        const used = Math.min(needed, queue[0].left);
        cost += used * queue[0].price;
        needed -= used;
        queue[0].left -= used;
        if (queue[0].left === 0) queue.shift();
      }
      expected[event.name] = needed === 0 ? cost : null;
    }

    const ledger = ledgerWith(...events.toReversed().map((event) => (event.isItem
      ? item(event.name, String(event.g1c), event.date)
      : topUp(String(event.g1c), (event.cents / 100).toFixed(2), event.date))));
    const rows = ledger.query('item_costs', USD);
    assert.equal(rows.length, Object.keys(expected).length);
    for (const row of rows) {
      if (expected[row.item] === null) assert.equal(row.value_cents, null);
      else assert.ok(Math.abs(row.value_cents - expected[row.item]) < 1e-6, row.item);
    }
    ledger.close();
  }
});

test('years add up to the totals', () => {
  const ledger = ledgerWith(PURCHASES);
  const years = ledger.query('by_year', USD);
  const sum = (key) => years.reduce((total, row) => total + row[key], 0);
  assert.ok(years.length > 1);
  assert.deepEqual(
    [sum('spent_cents'), sum('g1c_bought'), sum('g1c_spent')],
    [totals(ledger).spent_cents, totals(ledger).g1c_bought, totals(ledger).g1c_spent],
  );
});

test('G1C no top-up paid for is estimated at the basic G1C price of their day', () => {
  const estimate = (...lines) => ledgerWith(...lines).query('list_price_estimate', USD)[0].cents;
  near(estimate(item('Old', '800', '2018-07-08')), 1000);
  near(estimate(item('New', '800', '2018-07-09')), 800);

  const partly = ledgerWith(
    item('Old', '80', '2012-01-01'),
    item('New', '1,000', '2026-01-01'),
    topUp('600', '6.00', '2026-01-01'),
  ).query('list_price_estimate', USD)[0];
  assert.equal(partly.g1c, 480);
  near(partly.cents, 100 + 400);
  assert.equal(newLedger().query('list_price_estimate', USD)[0].cents, 0);
});

test('items and years without top-ups show the same estimate as the receipt', () => {
  const ledger = ledgerWith(
    item('Hat', '800', '2018-07-08'),
    item('Hat', '800', '2018-07-09'),
    item('Car', '1,000', '2026-01-01'),
  );
  const items = ledger.query('item_costs', USD);
  assert.deepEqual(items.map((row) => [row.item, row.value_cents, row.estimated_cents]), [['Hat', null, 1800], ['Car', null, 1000]]);
  const years = ledger.query('by_year', USD);
  assert.deepEqual(years.map((row) => [row.year, row.spent_cents, row.estimated_cents]), [['2026', 0, 1000], ['2018', 0, 1800]]);
  assert.equal(ledger.query('list_price_estimate', USD)[0].cents, 2800);
});

test('items can be searched by part of their name', () => {
  const ledger = ledgerWith(
    topUp('1,000', '10.00', '2026-01-01'),
    item('500 Joker Tickets', '80', '2026-01-02'),
    item('500 Joker Tickets', '80', '2026-01-03'),
    item('Joker Mask 100%', '200', '2025-12-01'),
    item('Mirage S-24', '300', '2026-01-02'),
  );
  const find = (search) => ledger.query('item_costs', { ...USD, search });

  const found = find('joker');
  assert.deepEqual(found.map((row) => row.item), ['Joker Mask 100%', '500 Joker Tickets']);
  assert.deepEqual([found[0].found_g1c, found[0].found_estimates], [360, 1]);
  near(found[0].found_cents, 160 + 200);
  assert.deepEqual(find('100%').map((row) => row.item), ['Joker Mask 100%']);
  assert.equal(find('_').length, 0);
  assert.equal(find('').length, 3);
});

test('only what top-ups do not cover is estimated', () => {
  const ledger = ledgerWith(
    item('Later', '500', '2026-02-01'),
    topUp('500', '4.00', '2026-01-15'),
    item('Early', '300', '2025-12-01'),
  );
  const items = Object.fromEntries(ledger.query('item_costs', USD).map((row) => [row.item, [row.value_cents, row.estimated_cents]]));
  assert.deepEqual(items, { Later: [400, null], Early: [null, 300] });
  assert.deepEqual(ledger.query('by_year', USD).map((row) => [row.spent_cents, row.estimated_cents]), [[400, 0], [0, 300]]);
});

test('estimates are converted at the rate of the year, but payments are not', () => {
  const ledger = ledgerWith(
    item('Hat', '1,000', '2024-06-01'),
    item('Hat', '1,000', '2022-12-31'),
    topUp('500', '6.00', '2026-01-01'),
  );
  const rate = (currency, day) => ledger.runOnCopy(
    `SELECT per_dollar FROM exchange_rates WHERE currency = '${currency}' AND '${day}' >= starts_on AND '${day}' < ends_on`,
  ).values.flat();
  for (const currency of CURRENCIES) {
    for (const day of ['2005-01-01', '2010-01-01', '2022-12-31', '2024-06-01', '2099-01-01']) assert.equal(rate(currency, day).length, 1);
    const expected = 1000 * (rate(currency, '2024-06-01')[0] + rate(currency, '2022-12-31')[0]);
    near(ledger.query('list_price_estimate', { currency })[0].cents, expected);
    near(ledger.query('item_costs', { currency })[0].estimated_cents, expected);
    const years = ledger.query('by_year', { currency });
    near(years.reduce((sum, row) => sum + row.estimated_cents, 0), expected);
    assert.equal(years[0].spent_cents, 600);
  }
  assert.deepEqual([rate('USD', '2024-06-01'), rate('GBP', '2024-06-01')], [[1], [0.7823]]);
});

test('payment method shares add up to one', () => {
  const rows = ledgerWith(
    topUp('500', '6.00', '2026-01-01', 'Steam'),
    topUp('1,650', '18.00', '2026-01-02', 'PayPal'),
    item('Skin', '479', '2026-01-02'),
  ).query('payment_methods');
  assert.deepEqual(rows.map((row) => [row.method, row.share]), [['PayPal', 0.75], ['Steam', 0.25]]);
});

test('the text export rebuilds the same ledger', () => {
  const original = ledgerWith(PURCHASES, 'Bundle\t1234.05\tPayPal\t2026-01-02');
  const copy = ledgerWith(original.toText());
  assert.deepEqual(totals(copy), totals(original));
  assert.equal(copy.toText(), original.toText());
});

test('a saved database can be opened again', () => {
  const original = ledgerWith(PURCHASES);
  const reopened = newLedger(original.toBytes());
  assert.deepEqual(totals(reopened), totals(original));
  assert.deepEqual(totals(original), totals(ledgerWith(PURCHASES)));
  assert.deepEqual(reopened.query('item_costs', USD), original.query('item_costs', USD));
});

test('a damaged save is refused instead of shown as wrong totals', () => {
  assert.throws(() => newLedger(new Uint8Array(4096).fill(7)));

  const bytes = ledgerWith(PURCHASES).toBytes();
  assert.throws(() => newLedger(bytes.slice(0, bytes.length / 2)));

  const other = bytes.slice();
  other[63] = 99; // the last byte of user_version in the file header
  assert.throws(() => newLedger(other), /different version/);
});

test('typed SQL runs on a copy', () => {
  const ledger = ledgerWith(PURCHASES);
  const before = totals(ledger);
  const result = ledger.runOnCopy('DELETE FROM purchases; SELECT COUNT(*) AS n FROM purchases');
  assert.deepEqual(result, { columns: ['n'], values: [[0]], hasMore: false });
  assert.deepEqual(totals(ledger), before);
  assert.throws(() => ledger.runOnCopy('SELECT nope'));
  assert.equal(ledger.runOnCopy('SELECT * FROM purchases', 5).hasMore, true);
});
