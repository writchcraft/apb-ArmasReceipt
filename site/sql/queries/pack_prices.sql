-- The same pack can appear more than once if its price changed.
SELECT
    RANK() OVER (ORDER BY 1.0 * price_cents / g1c_in) AS value_rank,
    g1c_in,
    price_cents,
    1000.0 * price_cents / g1c_in                     AS cents_per_1000,
    COUNT(*)                                          AS times_bought,
    MIN(bought_on)                                    AS first_bought,
    MAX(bought_on)                                    AS last_bought
FROM purchases
WHERE kind = 'topup'
GROUP BY g1c_in, price_cents
ORDER BY value_rank, g1c_in DESC;
