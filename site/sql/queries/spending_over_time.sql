-- :unit is 'month' or 'year'. The recursive calendar keeps the periods in
-- which nothing was bought, so the chart shows gaps as gaps.
WITH RECURSIVE
span AS (
    SELECT MIN(bought_on) AS first_day, MAX(bought_on) AS last_day
    FROM purchases
    WHERE price_cents > 0
),
calendar (starts_on) AS (
    SELECT date(first_day, 'start of ' || :unit)
    FROM span
    WHERE first_day IS NOT NULL
    UNION ALL
    SELECT date(starts_on, '+1 ' || :unit)
    FROM calendar, span
    WHERE date(starts_on, '+1 ' || :unit) <= last_day
)
SELECT
    calendar.starts_on,
    COUNT(purchases.purchase_id)              AS payments,
    COALESCE(SUM(purchases.price_cents), 0)   AS spent_cents,
    SUM(COALESCE(SUM(purchases.price_cents), 0))
        OVER (ORDER BY calendar.starts_on)    AS running_cents
FROM calendar
LEFT JOIN purchases
    ON purchases.price_cents > 0
    AND purchases.bought_on >= calendar.starts_on
    AND purchases.bought_on < date(calendar.starts_on, '+1 ' || :unit)
GROUP BY calendar.starts_on
ORDER BY calendar.starts_on;
