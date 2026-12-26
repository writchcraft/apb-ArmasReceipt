-- G1C spent on items that no top-up here paid for, and its basic US price
-- in :currency at the average exchange rate of each year.
SELECT
    COALESCE(SUM(g1c_list_price.unpaid_g1c), 0)     AS g1c,
    COALESCE(SUM(g1c_list_price.unpaid_usd_cents
        * exchange_rates.per_dollar), 0)            AS cents
FROM g1c_list_price
JOIN exchange_rates
    ON exchange_rates.currency = :currency
    AND g1c_list_price.bought_on >= exchange_rates.starts_on
    AND g1c_list_price.bought_on < exchange_rates.ends_on;
