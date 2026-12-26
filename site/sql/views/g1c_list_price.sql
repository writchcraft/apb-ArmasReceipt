-- What each item would have cost in US dollars at the basic G1C price of its
-- day, and the part of it that no top-up here paid for (see g1c_used).
-- Rates: https://forums.gamersfirst.com/topic/2286-6-days-of-player-appreciation-free-premium-armas-sale/
CREATE TEMP VIEW IF NOT EXISTS g1c_list_price AS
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
items_bought AS (
    SELECT
        purchases.purchase_id,
        purchases.bought_on,
        purchases.g1c_out,
        purchases.g1c_out - COALESCE(paid.g1c, 0) AS unpaid_g1c
    FROM purchases
    LEFT JOIN paid ON paid.item_purchase_id = purchases.purchase_id
    WHERE purchases.kind = 'item'
)
SELECT
    items_bought.purchase_id,
    items_bought.bought_on,
    100.0 * items_bought.g1c_out / periods.g1c_per_dollar    AS usd_cents,
    items_bought.unpaid_g1c,
    100.0 * items_bought.unpaid_g1c / periods.g1c_per_dollar AS unpaid_usd_cents
FROM items_bought
JOIN periods
    ON items_bought.bought_on >= periods.starts_on
    AND items_bought.bought_on < periods.ends_on;
