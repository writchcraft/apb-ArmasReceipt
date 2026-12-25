import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePurchases } from '../site/js/parser.js';

const one = (line) => {
  const { rows, unread } = parsePurchases(line);
  assert.deepEqual(unread, []);
  assert.equal(rows.length, 1);
  return rows[0];
};

test('reads a G1C top-up', () => {
  assert.deepEqual(one('Checkout G1C (1,100) \t12.00 \tPayPal \t2026-01-12'), {
    lineNo: 1,
    kind: 'topup',
    item: 'Checkout G1C (1,100)',
    method: 'PayPal',
    boughtOn: '2026-01-12',
    priceCents: 1200,
    g1cIn: 1100,
    g1cOut: 0,
  });
});

test('reads an item bought with G1C', () => {
  const row = one("Joker RFP-9 'Fang' (Account Lifetime) \t1,199 G1C \tG1 Credits \t2026-01-03");
  assert.equal(row.kind, 'item');
  assert.equal(row.item, "Joker RFP-9 'Fang' (Account Lifetime)");
  assert.equal(row.g1cOut, 1199);
  assert.equal(row.priceCents, 0);
});

test('reads an item bought directly with money', () => {
  const row = one('Starter Bundle\t$19.99\tPayPal\t2026-01-03');
  assert.equal(row.kind, 'cash');
  assert.equal(row.priceCents, 1999);
});

test('reads rows whose tabs became spaces, including names with numbers', () => {
  assert.equal(one('Checkout G1C (4,560) 40.00 PayPal 2026-01-03').g1cIn, 4560);

  const tickets = one('500 Joker Tickets 80 G1C G1 Credits 2026-01-21');
  assert.equal(tickets.item, '500 Joker Tickets');
  assert.equal(tickets.g1cOut, 80);
  assert.equal(tickets.method, 'G1 Credits');

  const rifle = one('OCA-EW 626-SD NFCP3 (Account Lifetime) 1,759 G1C G1 Credits 2026-01-03');
  assert.equal(rifle.item, 'OCA-EW 626-SD NFCP3 (Account Lifetime)');
  assert.equal(rifle.g1cOut, 1759);
});

test('reads tables copied with one cell per line', () => {
  const { rows, unread } = parsePurchases(
    'Checkout G1C (500)\n6.00\nPayPal\n2026-01-11\n\nCharacter Slot\n639 G1C\nG1 Credits\n2026-01-06',
  );
  assert.deepEqual(rows.map((row) => row.kind), ['topup', 'item']);
  assert.deepEqual(unread, []);
});

test('reads the page that puts the date and time before the payment', () => {
  const expected = one('500 Joker Tickets\t80 G1C\tG1 Credits\t2026-01-21');
  assert.deepEqual(one('500 Joker Tickets \t80 G1C \t2026-01-21 23:28 \tG1 Credits'), expected);
  assert.deepEqual(one('500 Joker Tickets 80 G1C 2026-01-21 23:28 G1 Credits'), expected);
  assert.deepEqual(one('500 Joker Tickets\n80 G1C\n2026-01-21 23:28\nG1 Credits'), expected);
  assert.equal(one('Checkout G1C (1,100)\t12.00\t2026-01-21 23:28\tPayPal').kind, 'topup');

  const heading = 'PURCHASE HISTORY\nProduct\tPrice\tDate\tPayment Type\n';
  assert.deepEqual(parsePurchases(heading), { rows: [], unread: [] });
  assert.deepEqual(parsePurchases(heading.replaceAll('\t', '\n')), { rows: [], unread: [] });
  assert.equal(parsePurchases('Hat\t99 G1C\t2026-02-31 10:00\tG1 Credits').rows.length, 0);
});

test('converts prices to exact cents', () => {
  const cents = (price) => one(`Checkout G1C (500)\t${price}\tPayPal\t2026-01-11`).priceCents;
  assert.equal(cents('23.99'), 2399);
  assert.equal(cents('8.5'), 850);
  assert.equal(cents('12'), 1200);
  assert.equal(cents('1,199.00'), 119900);
  assert.equal(cents('12,00'), 1200);
  assert.equal(cents('€ 9.10'), 910);
});

test('ignores headings and page controls', () => {
  const { rows, unread } = parsePurchases(
    'PURCHASE HISTORY\nPurchase\tPrice\tPayment\tDate Purchased\n' +
      'Checkout G1C (500)\t6.00\tPayPal\t2026-01-11\n' +
      'Showing 1 to 15 of 45 entries\nPrevious\n1\n2\n3\nNext',
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(unread, []);
});

test('reports lines it cannot read instead of guessing', () => {
  const bad = [
    'Checkout G1C (500)\tfree\tPayPal\t2026-01-11',
    'Checkout G1C (500)\t6.00\tPayPal\t2026-02-30',
    'Checkout G1C (500)\t-6.00\tPayPal\t2026-01-11',
    'Checkout G1C (5,00)\t6.00\tPayPal\t2026-01-11',
    'hello',
  ];
  const { rows, unread } = parsePurchases(bad.join('\r\n'));
  assert.deepEqual(rows, []);
  assert.deepEqual(unread.map((line) => line.lineNo), [1, 2, 3, 4, 5]);
});
