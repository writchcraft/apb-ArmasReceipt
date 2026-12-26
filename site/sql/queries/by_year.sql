-- estimated_cents covers the G1C that no top-up here paid for, in :currency.
SELECT
    strftime('%Y', purchases.bought_on)             AS year,
    SUM(purchases.price_cents)                      AS spent_cents,
    COALESCE(SUM(g1c_list_price.unpaid_usd_cents
        * exchange_rates.per_dollar), 0)            AS estimated_cents,
    SUM(purchases.g1c_in)                           AS g1c_bought,
    SUM(purchases.g1c_out)                          AS g1c_spent
FROM purchases
JOIN exchange_rates
    ON exchange_rates.currency = :currency
    AND purchases.bought_on >= exchange_rates.starts_on
    AND purchases.bought_on < exchange_rates.ends_on
LEFT JOIN g1c_list_price USING (purchase_id)
GROUP BY year
ORDER BY year DESC;
