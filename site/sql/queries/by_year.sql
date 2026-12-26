-- estimated_usd_cents covers the G1C that no top-up here paid for.
SELECT
    strftime('%Y', purchases.bought_on)                AS year,
    SUM(purchases.price_cents)                         AS spent_cents,
    COALESCE(SUM(g1c_list_price.unpaid_usd_cents), 0)  AS estimated_usd_cents,
    SUM(purchases.g1c_in)                              AS g1c_bought,
    SUM(purchases.g1c_out)                             AS g1c_spent
FROM purchases
LEFT JOIN g1c_list_price USING (purchase_id)
GROUP BY year
ORDER BY year DESC;
