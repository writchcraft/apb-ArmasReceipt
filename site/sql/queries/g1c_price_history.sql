-- LAG compares each top-up with the one before it.
WITH priced AS (
    SELECT
        purchase_id,
        bought_on,
        g1c_in,
        price_cents,
        1000.0 * price_cents / g1c_in AS cents_per_1000
    FROM purchases
    WHERE kind = 'topup'
)
SELECT
    bought_on,
    g1c_in,
    price_cents,
    cents_per_1000,
    cents_per_1000 - LAG(cents_per_1000)
        OVER (ORDER BY bought_on, purchase_id DESC) AS change_cents
FROM priced
ORDER BY bought_on, purchase_id DESC;
