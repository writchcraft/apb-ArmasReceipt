-- Same four columns as the GamersFirst page, so the export can be pasted back in.
SELECT
    items.name AS purchase,
    CASE purchases.kind
        WHEN 'item' THEN printf('%,d G1C', purchases.g1c_out)
        ELSE printf('%d.%02d', purchases.price_cents / 100, purchases.price_cents % 100)
    END AS price,
    payment_methods.name AS payment,
    purchases.bought_on AS date_purchased
FROM purchases
JOIN items USING (item_id)
JOIN payment_methods USING (method_id)
ORDER BY purchases.bought_on DESC, purchases.purchase_id;
