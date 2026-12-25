// Turns text copied from the GamersFirst purchase history into rows. There are
// two history pages. One puts the payment before the date, the other the date
// and time before the payment. The time is dropped so that a purchase copied
// from both pages is still recognised as the same one.
//
//   Checkout G1C (1,100)   12.00      PayPal       2025-06-21   money for G1C
//   500 Joker Tickets      80 G1C     G1 Credits   2025-06-22   G1C for an item
//   500 Joker Tickets      80 G1C     2025-06-22 19:05   G1 Credits

const TOP_UP = /^checkout\s+g1c\s*\(\s*([\d,.\s]+?)\s*\)/i;
const G1C_PRICE = /^([\d,]+)\s*G1C$/i;
const MONEY_PRICE = /^(?:[A-Z]{0,2}\p{Sc}\s*)?(\d[\d,]*)(?:\.(\d{1,2}))?$/u; // 12.00, $12.00, R$ 12.00
const DATE = /^(\d{4}-\d{2}-\d{2})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/;

// Used when a browser or chat app turned the tabs into spaces.
const SPACED_LINES = [
  /^(.+)\s+((?:[A-Z]{0,2}\p{Sc})?\d[\d,]*(?:\.\d{1,2})?(?:\s*G1C)?)\s+(\D.*?)\s+(\d{4}-\d{2}-\d{2}(?:\s+[\d:]+)?)$/iu,
  /^(.+)\s+((?:[A-Z]{0,2}\p{Sc})?\d[\d,]*(?:\.\d{1,2})?(?:\s*G1C)?)\s+(\d{4}-\d{2}-\d{2}(?:\s+[\d:]+)?)\s+(\D.*)$/iu,
];

// Table headings and page controls that get copied along with the rows.
const PAGE_TEXT = [
  /^purchase( history)?(\s+price\s+payment\s+date purchased)?$/i,
  /^product(\s+price\s+date\s+payment type)?$/i,
  /^(price|payment|payment type|date|date purchased)$/i,
  /^showing\s+\d.*(entries|rows)/i,
  /^(first|previous|next|last|\d{1,4}|\s)+$/i,
];

const clean = (text) => text.replace(/\s+/g, ' ').trim();

function wholeNumber(text) {
  const isPlain = /^\d+$/.test(text) || /^\d{1,3}(,\d{3})+$/.test(text);
  return isPlain ? Number(text.replaceAll(',', '')) : null;
}

function toCents(text) {
  // "12,00" is a decimal comma: a thousands comma is always followed by three digits.
  const match = MONEY_PRICE.exec(text.replace(/,(\d{2})$/, '.$1'));
  if (!match) return null;
  const units = wholeNumber(match[1]);
  return units === null ? null : units * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

function toDay(text) {
  const day = DATE.exec(text)?.[1];
  if (!day) return null;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day) ? day : null;
}

function readCells(cells) {
  if (cells.length !== 4) return null;
  const [item, price, third, fourth] = cells;
  const [method, boughtOn] = toDay(third) ? [fourth, toDay(third)] : [third, toDay(fourth)];
  if (!item || !method || !boughtOn) return null;

  const row = { item, method, boughtOn, priceCents: 0, g1cIn: 0, g1cOut: 0 };

  const g1cPrice = G1C_PRICE.exec(price);
  if (g1cPrice) {
    const g1c = wholeNumber(g1cPrice[1]);
    return g1c === null ? null : { ...row, kind: 'item', g1cOut: g1c };
  }

  const cents = toCents(price);
  if (cents === null) return null;

  const topUp = TOP_UP.exec(item);
  if (!topUp) return { ...row, kind: 'cash', priceCents: cents };

  const g1c = wholeNumber(topUp[1]);
  return g1c ? { ...row, kind: 'topup', priceCents: cents, g1cIn: g1c } : null;
}

function readLine(line) {
  const cells = line.split('\t').map(clean).filter(Boolean);
  if (cells.length > 1) return readCells(cells);
  for (const pattern of SPACED_LINES) {
    const spaced = pattern.exec(clean(line));
    const row = spaced && readCells(spaced.slice(1).map(clean));
    if (row) return row;
  }
  return null;
}

/**
 * @param {string} text
 * @returns {{ rows: object[], unread: { lineNo: number, text: string }[] }}
 */
export function parsePurchases(text) {
  const lines = text
    .split(/\r\n|\r|\n/)
    .map((raw, index) => ({ lineNo: index + 1, raw, text: clean(raw) }))
    .filter((line) => line.text);

  const rows = [];
  const unread = [];

  for (let i = 0; i < lines.length; i += 1) {
    const { lineNo, raw, text: lineText } = lines[i];

    let row = readLine(raw);
    if (!row) {
      // Some phones copy a table with one cell per line.
      row = readCells(lines.slice(i, i + 4).map((line) => line.text));
      if (row) i += 3;
    }

    if (row) rows.push({ ...row, lineNo });
    else if (!PAGE_TEXT.some((pattern) => pattern.test(lineText))) {
      unread.push({ lineNo, text: lineText });
    }
  }

  return { rows, unread };
}
