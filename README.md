<p align="center">
  <img src="docs/branding/cover.svg" alt="Armas Receipt" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/APB%20Reloaded-253044" alt="APB Reloaded"> <img src="https://img.shields.io/badge/SQLite-36545b" alt="SQLite">
</p>

<p align="center">
  <a href="#why-i-made-it">Why I made it</a> · <a href="#what-it-shows">What it shows</a> · <a href="#how-to-use-it">How to use it</a> · <a href="#how-i-used-sql">How I used SQL</a>
</p>

Paste your purchase history from GamersFirst and see how much money and G1C you have spent on APB Reloaded. **All the adding up is done in SQL**, by an SQLite database running inside the web page. Your purchases never leave your browser.

**[Open Armas Receipt](https://writchcraft.github.io/apb-ArmasReceipt/)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.jpg">
  <img src="docs/screenshot.jpg" alt="Armas Receipt with made-up purchases: the total spent on a paper receipt, above charts of spending per month and the price of G1C">
</picture>

*The screenshot uses [made-up purchases](tests/purchases.txt).*

## Why I made it

GamersFirst lists your purchases but does not add them up. The price of G1C has also changed over the years, so the amount of G1C you bought doesn't tell you what you paid.

## What it shows

- Total money spent, G1C bought, G1C spent and G1C left over
- Spending per month or year
- What 1,000 G1C cost you each time, and which packs were the best value
- What each item cost in G1C and in money, and which packs paid for it
- Money and G1C for each year
- A search box for your items, with what the matches cost together
- Your receipt as a picture to share, without item names
- A box for writing your own SQL queries against your purchases
- Light and dark themes, matching your system unless you choose one

## How to use it

1. Sign in to GamersFirst and open your [APB purchase history](https://www.gamersfirst.com/marketplace/ingame/purchase_history.php?gameID=20). It shows everything you bought with G1C on one page.
2. Select everything on that page, copy it and paste it into Armas Receipt.
3. Press **Add purchases**.

Rows look like this:

```text
Mirage S-24                 1,039 G1C   2026-10-16 18:00   G1 Credits
Vehicle Collector's Pack    2,183 G1C   2026-10-16 18:00   G1 Credits
Cisco Uber Bundle           2,153 G1C   2026-10-11 12:00   G1 Credits
```

Pasting the same purchases again doesn't count them twice.

## How I used SQL

Every number on the page comes from a file in [`site/sql`](site/sql). The page lists the SQL in "The SQL behind this page" at the bottom, and the tests run the same files.

**Spotting repeats without an order number.** Two identical rows could be one purchase pasted twice, or two real purchases on the same day. I number identical rows within each paste using `ROW_NUMBER()`, and a `UNIQUE` constraint includes that number. Three identical top-ups in one paste all count. Pasting that page again adds nothing. ([schema](site/sql/schema.sql), [import](site/sql/import/add_purchases.sql))

**Keeping the empty months.** Grouping by month would leave out months without purchases and make the gaps invisible. A recursive query builds the full calendar first, and a window function adds the running total. ([spending over time](site/sql/queries/spending_over_time.sql))

**Following the G1C price.** `LAG()` compares each top-up with the one before it, and `RANK()` orders the packs by value. If your top-ups go back far enough, the chart also marks July 9, 2018, when a US dollar [went from 80 to 100 G1C](https://forums.gamersfirst.com/topic/2286-6-days-of-player-appreciation-free-premium-armas-sale/). ([price history](site/sql/queries/g1c_price_history.sql), [packs](site/sql/queries/pack_prices.sql))

**Turning G1C back into money.** Items use up the oldest G1C first, so one item can be paid for by several packs at different prices. Running totals put all the bought G1C on one line. Each pack owns a stretch of it, each item uses up the next stretch, and a join finds where they overlap. An item can't use G1C that was bought after it, and G1C that no pack explains is left without a price. A test compares the result with a step-by-step simulation of 60 random histories. ([packs used](site/sql/views/g1c_used.sql), [item costs](site/sql/queries/item_costs.sql))

Prices are stored as whole cents, so totals have no rounding errors.

```mermaid
erDiagram
    IMPORTS ||--o{ PURCHASES : adds
    ITEMS ||--o{ PURCHASES : names
    PAYMENT_METHODS ||--o{ PURCHASES : pays
    PURCHASES {
        text kind "topup, item or cash"
        text bought_on
        int price_cents
        int g1c_in
        int g1c_out
        int occurrence "1, 2, 3 for identical rows"
    }
```

## Good to know

- **Missing pages mean missing money.** The receipt only knows what you paste. If G1C left over doesn't match your balance in the game, a page may be missing or you were given G1C.
- **Identical purchases split across two pages** look like a repeat. The page tells you what it skipped and lets you add it anyway.
- **The history has no currency.** "Paid in" says which currency your Checkout prices are in, so it doesn't convert those. Estimates start from US prices, so they are converted at the average exchange rate of each year, from the [European Central Bank](https://data.ecb.europa.eu/data/datasets/EXR) ([rates](site/sql/views/exchange_rates.sql)).
- **Without Checkout rows, the total is an estimate.** The `Checkout G1C` rows with the money you paid are only on the [older history page](https://www.gamersfirst.com/purchase-history/apb). You can paste those too, and a purchase copied from both pages counts once. If your Checkout rows cover only some of your items, the receipt shows the total you paid and estimates the rest separately. Item rows only show G1C, so the page uses the basic US price of the day: 80 G1C per $1 before July 9, 2018, and 100 since ([query](site/sql/views/g1c_list_price.sql)). Bonus G1C from bigger packs, sales and tax are not included. The date and rates are from [Little Orbit's announcement](https://forums.gamersfirst.com/topic/2286-6-days-of-player-appreciation-free-premium-armas-sale/). The idea of pricing each item by its date comes from [kevkof's purchase history tool](https://kevkof.com/history/).
- **Money per item assumes you spend your oldest G1C first.** The history doesn't say which pack paid for what.
- **Your receipt lives in one browser.** Clearing site data deletes it. Download the text file as a backup and paste it into any other browser to restore it.

## Privacy

There is no server, account or tracking. The page's [Content Security Policy](site/index.html) tells the browser to block requests to any other site. SQLite and the fonts are included in the repository, so nothing loads from elsewhere.

## Run it yourself

You need Node.js 24 or newer. There is no build step.

```bash
npm install
npm start
```

Then open <http://127.0.0.1:5120/>. Run the checks with `npm run lint` and `npm test`.

## Files

```text
site/                 the whole website, served as it is
  sql/                tables, import rules and queries
  js/parser.js        turns pasted text into rows
  js/ledger.js        runs the SQL files
  js/report.js        draws the receipt, tables and charts
  js/picture.js       draws the receipt as a picture
  vendor/             SQLite (sql.js) and the Barlow fonts
scripts/              local server, vendor file updater and link preview source
tests/                parser, SQL and page checks
```

Every push to `main` runs the tests and then publishes the site.

## Credits

[SQLite](https://sqlite.org/) through [sql.js](https://github.com/sql-js/sql.js) (MIT). [Barlow](https://github.com/jpt/barlow) typeface (SIL Open Font License). My own code is under the [MIT licence](LICENSE).

This is a fan project. It is not affiliated with or endorsed by GamersFirst or Little Orbit. APB Reloaded and item names belong to their owners.
