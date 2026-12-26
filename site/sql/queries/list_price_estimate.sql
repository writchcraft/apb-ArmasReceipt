-- G1C spent on items that no top-up here paid for, and its basic US price.
SELECT
    COALESCE(SUM(unpaid_g1c), 0)       AS g1c,
    COALESCE(SUM(unpaid_usd_cents), 0) AS usd_cents
FROM g1c_list_price;
