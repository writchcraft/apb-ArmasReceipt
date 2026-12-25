-- An item bought with G1C is valued at the G1C price of the latest day with a
-- top-up, up to and including the day the item was bought. Without an earlier
-- top-up there is no price to use, so the estimate stays NULL.
WITH daily_price AS (
    SELECT bought_on, 1.0 * SUM(price_cents) / SUM(g1c_in) AS cents_per_g1c
    FROM purchases
    WHERE kind = 'topup'
    GROUP BY bought_on
),
valued AS (
    SELECT
        purchases.item_id,
        purchases.g1c_out,
        CASE purchases.kind
            WHEN 'cash' THEN purchases.price_cents
            ELSE purchases.g1c_out * (
                SELECT daily_price.cents_per_g1c
                FROM daily_price
                WHERE daily_price.bought_on <= purchases.bought_on
                ORDER BY daily_price.bought_on DESC
                LIMIT 1
            )
        END AS value_cents
    FROM purchases
    WHERE purchases.kind IN ('item', 'cash')
)
SELECT
    items.name                                     AS item,
    COUNT(*)                                       AS times_bought,
    SUM(valued.g1c_out)                            AS g1c_spent,
    CASE WHEN COUNT(valued.value_cents) = COUNT(*)
        THEN SUM(valued.value_cents) END           AS value_cents
FROM valued
JOIN items USING (item_id)
GROUP BY items.item_id
ORDER BY g1c_spent DESC, value_cents DESC, item;
