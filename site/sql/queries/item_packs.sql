-- One row for each pack that helped pay for an item.
SELECT
    items.name         AS item,
    bought.bought_on   AS bought_on,
    pack.g1c_in        AS pack_g1c,
    pack.bought_on     AS pack_bought_on,
    g1c_used.g1c       AS g1c,
    g1c_used.cost_cents AS cost_cents
FROM g1c_used
JOIN purchases AS bought ON bought.purchase_id = g1c_used.item_purchase_id
JOIN purchases AS pack ON pack.purchase_id = g1c_used.topup_purchase_id
JOIN items ON items.item_id = bought.item_id
ORDER BY bought.bought_on DESC, bought.purchase_id, pack.bought_on DESC, pack.purchase_id;
