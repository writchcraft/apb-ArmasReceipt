-- G1C spent on items that no top-up here paid for (see g1c_used), and what it
-- would have cost in US dollars at the basic G1C price of the day.
-- Rates: https://forums.gamersfirst.com/topic/2286-6-days-of-player-appreciation-free-premium-armas-sale/
WITH rates (starts_on, g1c_per_dollar) AS (
    VALUES
        ('0001-01-01', 80),
        ('2018-07-09', 100)
),
periods AS (
    SELECT
        starts_on,
        LEAD(starts_on, 1, '9999-12-31') OVER (ORDER BY starts_on) AS ends_on,
        g1c_per_dollar
    FROM rates
),
paid AS (
    SELECT item_purchase_id, SUM(g1c) AS g1c
    FROM g1c_used
    GROUP BY item_purchase_id
),
unpaid AS (
    SELECT purchases.bought_on, purchases.g1c_out - COALESCE(paid.g1c, 0) AS g1c
    FROM purchases
    LEFT JOIN paid ON paid.item_purchase_id = purchases.purchase_id
    WHERE purchases.kind = 'item'
)
SELECT
    COALESCE(SUM(unpaid.g1c), 0)                                  AS g1c,
    COALESCE(SUM(100.0 * unpaid.g1c / periods.g1c_per_dollar), 0) AS usd_cents
FROM unpaid
JOIN periods
    ON unpaid.bought_on >= periods.starts_on
    AND unpaid.bought_on < periods.ends_on;
