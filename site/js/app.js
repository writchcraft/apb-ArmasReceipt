import { h } from './dom.js';
import { count, CURRENCIES, formatMoney } from './format.js';
import { Ledger, SQL_FILES } from './ledger.js';
import { parsePurchases } from './parser.js';
import { receiptPicture } from './picture.js';
import { renderReceipt, renderReport } from './report.js';
import { deleteBytes, loadBytes, saveBytes } from './storage.js';

const CURRENCY_KEY = 'armas-receipt.currency';
const element = (id) => document.getElementById(id);
const pasteBox = element('paste-box');
const status = element('status');
const clearDialog = element('clear-dialog');
const EXAMPLE_ROWS = pasteBox.placeholder;

const view = {}; // choices that survive a redraw: chart grouping, typed query
const otherTabs = new BroadcastChannel('armas-receipt');

let SQL;
let sql;
let ledger;
let currency = CURRENCIES[0];

function say(...content) {
  status.replaceChildren(...content.filter(Boolean));
}

async function fetchText(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Could not load ${path}.`);
  return response.text();
}

function render() {
  renderReceipt(element('receipt'), {
    totals: ledger.query('totals')[0],
    estimate: ledger.query('list_price_estimate', { currency })[0],
    currency,
  });
  renderReport(element('report'), {
    ledger, sql, currency, view, actions: { downloadText, downloadDatabase },
  });
  // The greyed-out example goes away once there is a real total beside it.
  pasteBox.placeholder = ledger.isEmpty ? EXAMPLE_ROWS : 'Paste more purchases here';
  element('clear').hidden = ledger.isEmpty;
  element('save-picture').hidden = ledger.isEmpty;
}

function replaceLedger(saved) {
  const next = new Ledger(SQL, sql, saved);
  ledger?.close();
  ledger = next;
}

async function save() {
  try {
    await (ledger.isEmpty ? deleteBytes() : saveBytes(ledger.toBytes()));
    otherTabs.postMessage('saved');
  } catch {
    status.append(h('p', { className: 'problem' }, 'Your browser would not save this. Download the text file below before you close the page.'));
  }
}

function lineList(summary, lines) {
  return h('details', {}, h('summary', {}, summary), h('ul', {}, lines.map((line) => h('li', {}, line))));
}

function describe({ importId, added, repeats }, unread) {
  const cents = added.reduce((sum, row) => sum + row.priceCents, 0);
  const g1c = added.reduce((sum, row) => sum + row.g1cOut, 0);
  const amounts = [cents && formatMoney(cents, currency), g1c && `${g1c.toLocaleString('en-US')} G1C`].filter(Boolean);

  return [
    h('p', {},
      added.length
        ? `Added ${count(added.length, 'purchase')}${amounts.length ? ` (${amounts.join(' and ')})` : ''}. `
        : 'Nothing new to add. ',
      importId !== null && h('button', { type: 'button', className: 'link', onclick: () => undo(importId) }, 'Undo')),
    repeats.length > 0 && h('div', {},
      h('p', {},
        `Skipped ${count(repeats.length, 'purchase')} already on your receipt. `,
        h('button', { type: 'button', className: 'link', onclick: () => addRows(repeats, { keepRepeats: true }) }, 'Add anyway')),
      lineList('Show skipped', repeats.map((row) => `${row.item}, ${row.boughtOn}`))),
    unread.length > 0 && h('div', { className: 'problem' },
      h('p', {}, `Could not read ${count(unread.length, 'line')}, so not counted.`),
      lineList('Show lines', unread.map((line) => `Line ${line.lineNo}: ${line.text}`))),
  ];
}

async function addRows(rows, { unread = [], keepRepeats = false } = {}) {
  try {
    const result = ledger.add(rows, { keepRepeats });
    render();
    say(...describe(result, unread));
    await save();
    return true;
  } catch (error) {
    say(h('p', { className: 'problem' }, `Nothing was added: ${error.message}`));
    return false;
  }
}

async function undo(importId) {
  ledger.undo(importId);
  render();
  say('Undone.');
  await save();
}

/** On a phone the receipt is below the paste box, so the new total would go unseen. */
function showTotal() {
  const { top, bottom } = element('total').getBoundingClientRect();
  if (top >= 0 && bottom <= window.innerHeight) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  element('receipt').scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
}

async function addFromBox() {
  const { rows, unread } = parsePurchases(pasteBox.value);
  if (!rows.length) {
    say(h('p', { className: 'problem' }, 'No purchases found. Copy whole rows, including the price, payment and date.'));
    return;
  }
  if (await addRows(rows, { unread })) {
    pasteBox.value = '';
    showTotal();
  }
}

function askToClear() {
  const purchases = ledger.query('all_purchases').length;
  element('clear-count').textContent = purchases === 1 ? 'your 1 purchase' : `all ${count(purchases, 'purchase')}`;
  clearDialog.showModal();
}

function setUpClearDialog() {
  element('clear-no').addEventListener('click', () => clearDialog.close());
  element('clear-yes').addEventListener('click', () => {
    clearDialog.close();
    clear();
  });
  // The dialog has no padding, so a click on the dialog itself is a click outside its box.
  clearDialog.addEventListener('click', (event) => {
    if (event.target === clearDialog) clearDialog.close();
  });
}

async function clear() {
  replaceLedger();
  view.itemSearch = '';
  render();
  say('Purchases cleared.');
  pasteBox.focus();
  await save();
}

function download(name, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function savePicture() {
  try {
    download('armas-receipt.png', 'image/png', await receiptPicture(element('receipt')));
  } catch (error) {
    say(h('p', { className: 'problem' }, `Could not make the picture: ${error.message}`));
  }
}

function downloadText() {
  download('armas-receipt.txt', 'text/plain', ledger.toText());
}

function downloadDatabase() {
  download('armas-receipt.sqlite', 'application/vnd.sqlite3', ledger.toBytes());
}

function setUpCurrency() {
  const select = element('currency');
  select.append(...CURRENCIES.map((code) => h('option', { value: code }, code)));
  try {
    const saved = localStorage.getItem(CURRENCY_KEY);
    if (CURRENCIES.includes(saved)) currency = saved;
  } catch { /* storage is blocked: keep the default */ }
  select.value = currency;
  select.addEventListener('change', () => {
    currency = select.value;
    try {
      localStorage.setItem(CURRENCY_KEY, currency);
    } catch { /* storage is blocked: the choice lasts until the page closes */ }
    render();
  });
}

/** The page stays usable when the saved purchases cannot be opened. */
function offerStartOver(saved, error) {
  const startOver = async () => {
    await deleteBytes();
    element('add').disabled = false;
    say('Ready for new purchases.');
    pasteBox.focus();
  };
  say(
    h('p', { className: 'problem' }, `Your saved purchases could not be opened: ${error.message}. Starting over deletes them from this browser, and you can paste your purchases again.`),
    h('div', { className: 'actions' },
      h('button', { type: 'button', className: 'danger', onclick: startOver }, 'Start over'),
      h('button', { type: 'button', onclick: () => download('armas-receipt-damaged.sqlite', 'application/vnd.sqlite3', saved) }, 'Download the file')));
}

async function start() {
  const [module, ...texts] = await Promise.all([
    window.initSqlJs({ locateFile: (file) => `vendor/sql.js/${file}` }),
    ...SQL_FILES.map((name) => fetchText(`sql/${name}.sql`)),
  ]);
  SQL = module;
  sql = Object.fromEntries(SQL_FILES.map((name, index) => [name, texts[index]]));

  let warning = '';
  let saved;
  try {
    saved = await loadBytes();
  } catch {
    warning = 'This browser blocks storage, so your receipt will not be saved.';
  }
  let damage;
  try {
    replaceLedger(saved);
  } catch (error) {
    damage = error;
    replaceLedger();
  }

  setUpCurrency();
  render();
  if (damage) offerStartOver(saved, damage);
  else say(warning);

  element('add').disabled = Boolean(damage);
  element('add').addEventListener('click', addFromBox);
  element('clear').addEventListener('click', askToClear);
  element('save-picture').addEventListener('click', savePicture);
  setUpClearDialog();
  otherTabs.addEventListener('message', async () => {
    replaceLedger(await loadBytes());
    render();
    element('add').disabled = false;
    say('Updated from another tab.');
  });
}

start().catch((error) => {
  console.error(error);
  say(h('p', { className: 'problem' }, `The page could not start: ${error.message}`));
});
