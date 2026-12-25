SELECT
    COALESCE(SUM(price_cents), 0)                                   AS spent_cents,
    COALESCE(SUM(price_cents) FILTER (WHERE kind = 'topup'), 0)     AS topup_cents,
    COALESCE(SUM(price_cents) FILTER (WHERE kind = 'cash'), 0)      AS cash_cents,
    COALESCE(SUM(g1c_in), 0)                                        AS g1c_bought,
    COALESCE(SUM(g1c_out), 0)                                       AS g1c_spent,
    COUNT(*) FILTER (WHERE kind = 'topup')                          AS topups,
    COUNT(*) FILTER (WHERE kind = 'item')                           AS items,
    COUNT(*) FILTER (WHERE kind = 'cash')                           AS cash_items,
    1000.0 * SUM(price_cents) FILTER (WHERE kind = 'topup')
        / NULLIF(SUM(g1c_in), 0)                                    AS cents_per_1000,
    MIN(bought_on)                                                  AS first_day,
    MAX(bought_on)                                                  AS last_day
FROM purchases;
