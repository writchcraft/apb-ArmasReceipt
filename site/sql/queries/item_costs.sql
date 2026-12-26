-- What each item cost, from the top-ups that paid for it (see g1c_used).
-- If they don't cover all of its G1C, the cost stays NULL and the basic US
-- price is given instead (see g1c_list_price).
WITH paid AS (
    SELECT item_purchase_id, SUM(g1c) AS g1c, SUM(cost_cents) AS cost_cents
    FROM g1c_used
    GROUP BY item_purchase_id
),
valued AS (
    SELECT
        purchases.item_id,
        purchases.g1c_out,
        g1c_list_price.usd_cents,
        CASE
            WHEN purchases.kind = 'cash' THEN purchases.price_cents
            WHEN COALESCE(paid.g1c, 0) = purchases.g1c_out THEN COALESCE(paid.cost_cents, 0)
        END AS value_cents
    FROM purchases
    LEFT JOIN paid ON paid.item_purchase_id = purchases.purchase_id
    LEFT JOIN g1c_list_price ON g1c_list_price.purchase_id = purchases.purchase_id
    WHERE purchases.kind IN ('item', 'cash')
)
SELECT
    items.name                                     AS item,
    COUNT(*)                                       AS times_bought,
    SUM(valued.g1c_out)                            AS g1c_spent,
    CASE WHEN COUNT(valued.value_cents) = COUNT(*)
        THEN SUM(valued.value_cents) END           AS value_cents,
    CASE WHEN COUNT(valued.value_cents) < COUNT(*) AND COUNT(valued.usd_cents) = COUNT(*)
        THEN SUM(valued.usd_cents) END             AS estimated_usd_cents
FROM valued
JOIN items USING (item_id)
GROUP BY items.item_id
ORDER BY g1c_spent DESC, value_cents DESC, item;
