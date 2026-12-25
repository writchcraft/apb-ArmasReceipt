SELECT
    strftime('%Y', bought_on)           AS year,
    SUM(price_cents)                    AS spent_cents,
    SUM(g1c_in)                         AS g1c_bought,
    SUM(g1c_out)                        AS g1c_spent
FROM purchases
GROUP BY year
ORDER BY year DESC;
