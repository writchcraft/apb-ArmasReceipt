const LOCALE = 'en-US';

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'BRL', 'PLN', 'SEK', 'CHF'];

const day = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: 'UTC' });
const months = Object.fromEntries(['long', 'short'].map((length) =>
  [length, new Intl.DateTimeFormat(LOCALE, { month: length, year: 'numeric', timeZone: 'UTC' })]));

const asDate = (iso) => new Date(`${iso}T00:00:00Z`);

export const formatNumber = (value) => value.toLocaleString(LOCALE);
export const formatDay = (iso) => day.format(asDate(iso));
export const formatPeriod = (iso, unit, length = 'long') =>
  (unit === 'year' ? iso.slice(0, 4) : months[length].format(asDate(iso)));
export const formatShare = (share) =>
  share.toLocaleString(LOCALE, { style: 'percent', maximumFractionDigits: 1 });

export const formatMoney = (cents, currency) =>
  (cents / 100).toLocaleString(LOCALE, { style: 'currency', currency });

export const formatAxisMoney = (cents, currency, step) =>
  (cents / 100).toLocaleString(LOCALE, {
    style: 'currency',
    currency,
    minimumFractionDigits: step % 100 ? 2 : 0,
    maximumFractionDigits: step % 100 ? 2 : 0,
  });

export const count = (n, one, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;
