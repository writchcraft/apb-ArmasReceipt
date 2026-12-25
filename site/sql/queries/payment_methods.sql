SELECT
    payment_methods.name                                        AS method,
    COUNT(*)                                                    AS payments,
    SUM(purchases.price_cents)                                  AS spent_cents,
    1.0 * SUM(purchases.price_cents)
        / NULLIF(SUM(SUM(purchases.price_cents)) OVER (), 0)    AS share
FROM purchases
JOIN payment_methods USING (method_id)
WHERE purchases.kind IN ('topup', 'cash')
GROUP BY payment_methods.method_id
ORDER BY spent_cents DESC, method;
