import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { source, target, VENDORED } from '../scripts/vendor.js';
import { axisTicks } from '../site/js/charts.js';
import { formatMoney, formatPeriod } from '../site/js/format.js';
import { read } from './helpers.js';

test('vendored files match the installed packages', () => {
  for (const [from, to] of Object.entries(VENDORED)) {
    assert.ok(readFileSync(source(from)).equals(readFileSync(target(to))), `${to} differs: run npm run vendor`);
  }
});

test('the page only links to files that exist', () => {
  const links = [...read('index.html').matchAll(/(?:src|href)="(?!https:)([^"]+)"/g)].map((match) => match[1]);
  links.push(read('index.html').match(/og:image" content="https:\/\/writchcraft\.github\.io\/apb-ArmasReceipt\/([^"]+)"/)[1]);
  assert.ok(links.length >= 4);
  for (const link of links) assert.ok(existsSync(new URL(`../site/${link}`, import.meta.url)), link);
});

test('axis ticks cover the data with round steps', () => {
  assert.deepEqual(axisTicks(0, 8400), { ticks: [0, 2500, 5000, 7500, 10000], step: 2500 });
  assert.deepEqual(axisTicks(0, 0).ticks.length, 2);
  const { ticks } = axisTicks(850, 1224);
  assert.ok(ticks[0] <= 850 && ticks.at(-1) >= 1224);
});

test('money and dates are formatted from cents and ISO dates', () => {
  assert.equal(formatMoney(123405, 'USD'), '$1,234.05');
  assert.equal(formatMoney(100000, 'EUR'), '€1,000.00');
  assert.equal(formatPeriod('2026-12-01', 'month'), 'December 2026');
  assert.equal(formatPeriod('2026-01-01', 'year'), '2026');
});
