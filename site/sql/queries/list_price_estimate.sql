-- What the items would have cost in US dollars at the basic G1C price of their
-- day. Used when there are no top-ups to say what was really paid.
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
)
SELECT
    COALESCE(SUM(100.0 * purchases.g1c_out / periods.g1c_per_dollar), 0) AS usd_cents
FROM purchases
JOIN periods
    ON purchases.bought_on >= periods.starts_on
    AND purchases.bought_on < periods.ends_on
WHERE purchases.kind = 'item';
