// Writes site/sql/views/exchange_rates.sql from the European Central Bank's
// daily reference rates. Run it with: npm run rates
import { writeFileSync } from 'node:fs';
import { CURRENCIES } from '../site/js/format.js';

const FIRST_YEAR = 2010; // APB came out in 2010
const others = CURRENCIES.filter((code) => code !== 'EUR');
const url = `https://data-api.ecb.europa.eu/service/data/EXR/D.${others.join('+')}.EUR.SP00.A`
  + `?startPeriod=${FIRST_YEAR}-01-01&format=csvdata&detail=dataonly`;

const response = await fetch(url);
if (!response.ok) throw new Error(`The ECB answered ${response.status}.`);
const [header, ...lines] = (await response.text()).trim().split(/\r?\n/).map((line) => line.split(','));
const column = (name) => header.indexOf(name);

// The ECB gives units per euro. Dividing by that day's dollars gives units per dollar.
const days = new Map();
for (const line of lines) {
  const day = line[column('TIME_PERIOD')];
  const value = Number(line[column('OBS_VALUE')]);
  if (!value) continue;
  if (!days.has(day)) days.set(day, { EUR: 1 });
  days.get(day)[line[column('CURRENCY')]] = value;
}

const lastDay = [...days.keys()].sort().at(-1);
const rows = [];
for (const currency of CURRENCIES) {
  for (let year = FIRST_YEAR; year <= Number(lastDay.slice(0, 4)); year += 1) {
    const rates = [...days]
      .filter(([day, perEuro]) => day.startsWith(`${year}-`) && perEuro.USD && perEuro[currency])
      .map(([, perEuro]) => perEuro[currency] / perEuro.USD);
    if (!rates.length) throw new Error(`No ${currency} rates for ${year}.`);
    const average = rates.reduce((sum, rate) => sum + rate, 0) / rates.length;
    rows.push(`        ('${currency}', ${year}, ${average.toFixed(4)})`);
  }
}

writeFileSync(new URL('../site/sql/views/exchange_rates.sql', import.meta.url), `-- What one US dollar was worth on average in each year.
-- Made by scripts/exchange-rates.js from the European Central Bank's daily
-- reference rates up to ${lastDay}: https://data.ecb.europa.eu/data/datasets/EXR
-- Days before the first year or after the last one use the nearest year.
CREATE TEMP VIEW IF NOT EXISTS exchange_rates AS
WITH averages (currency, year, per_dollar) AS (
    VALUES
${rows.join(',\n')}
)
SELECT
    currency,
    CASE WHEN LAG(year) OVER by_currency IS NULL
        THEN '0001-01-01' ELSE year || '-01-01' END                    AS starts_on,
    COALESCE(LEAD(year) OVER by_currency || '-01-01', '9999-12-31')    AS ends_on,
    per_dollar
FROM averages
WINDOW by_currency AS (PARTITION BY currency ORDER BY year);
`);
console.log(`${rows.length} rates up to ${lastDay}`);
