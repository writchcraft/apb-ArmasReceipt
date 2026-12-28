-- What each item cost, from the top-ups that paid for it (see g1c_used).
-- If they don't cover all of its G1C, the cost stays NULL and the basic US
-- price is given instead (see g1c_list_price), converted to :currency.
-- With :search, only items with that text in their name are listed. The found
-- columns add up everything listed.
WITH paid AS (
    SELECT item_purchase_id, SUM(g1c) AS g1c, SUM(cost_cents) AS cost_cents
    FROM g1c_used
    GROUP BY item_purchase_id
),
valued AS (
    SELECT
        purchases.item_id,
        purchases.g1c_out,
        g1c_list_price.usd_cents * exchange_rates.per_dollar AS list_cents,
        CASE
            WHEN purchases.kind = 'cash' THEN purchases.price_cents
            WHEN COALESCE(paid.g1c, 0) = purchases.g1c_out THEN COALESCE(paid.cost_cents, 0)
        END AS value_cents
    FROM purchases
    JOIN exchange_rates
        ON exchange_rates.currency = :currency
        AND purchases.bought_on >= exchange_rates.starts_on
        AND purchases.bought_on < exchange_rates.ends_on
    LEFT JOIN paid ON paid.item_purchase_id = purchases.purchase_id
    LEFT JOIN g1c_list_price ON g1c_list_price.purchase_id = purchases.purchase_id
    WHERE purchases.kind IN ('item', 'cash')
),
listed AS (
    SELECT
        items.name                                     AS item,
        COUNT(*)                                       AS times_bought,
        SUM(valued.g1c_out)                            AS g1c_spent,
        CASE WHEN COUNT(valued.value_cents) = COUNT(*)
            THEN SUM(valued.value_cents) END           AS value_cents,
        CASE WHEN COUNT(valued.value_cents) < COUNT(*) AND COUNT(valued.list_cents) = COUNT(*)
            THEN SUM(valued.list_cents) END            AS estimated_cents
    FROM valued
    JOIN items USING (item_id)
    WHERE instr(lower(items.name), lower(COALESCE(:search, ''))) > 0
    GROUP BY items.item_id
)
SELECT
    item,
    times_bought,
    g1c_spent,
    value_cents,
    estimated_cents,
    SUM(g1c_spent) OVER ()                         AS found_g1c,
    CASE WHEN COUNT(COALESCE(value_cents, estimated_cents)) OVER () = COUNT(*) OVER ()
        THEN SUM(COALESCE(value_cents, estimated_cents)) OVER () END AS found_cents,
    COUNT(estimated_cents) OVER ()                 AS found_estimates
FROM listed
ORDER BY g1c_spent DESC, value_cents DESC, item;
