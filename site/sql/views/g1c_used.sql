-- Which top-ups paid for which items, using up the oldest G1C first.
--
-- Put all bought G1C on one line, in order. Each top-up owns a stretch of that
-- line and each item uses up the next stretch. Where the two overlap, that
-- top-up paid for that item.
CREATE TEMP VIEW IF NOT EXISTS g1c_used AS
WITH in_order AS (
    -- The history has no times, so top-ups come first within a day. It lists
    -- the newest purchase first, so a higher purchase_id is an older purchase.
    SELECT
        *,
        ROW_NUMBER() OVER (ORDER BY bought_on, kind = 'item', purchase_id DESC) AS step
    FROM purchases
    WHERE kind IN ('topup', 'item')
),
running AS (
    SELECT
        *,
        SUM(g1c_in) OVER (ORDER BY step)  AS total_in,
        SUM(g1c_out) OVER (ORDER BY step) AS total_out
    FROM in_order
),
explained AS (
    -- G1C spent before it was bought came from a missing page or a gift. The
    -- worst shortfall so far is the spending that no top-up can explain.
    SELECT
        *,
        total_out - MAX(0, MAX(total_out - total_in) OVER (ORDER BY step)) AS paid_out
    FROM running
),
stretches AS (
    SELECT *, LAG(paid_out, 1, 0) OVER (ORDER BY step) AS paid_out_before
    FROM explained
),
overlaps AS (
    SELECT
        item.purchase_id  AS item_purchase_id,
        topup.purchase_id AS topup_purchase_id,
        topup.price_cents,
        topup.g1c_in,
        MIN(topup.total_in, item.paid_out)
            - MAX(topup.total_in - topup.g1c_in, item.paid_out_before) AS g1c
    FROM stretches AS item
    JOIN stretches AS topup
        ON topup.kind = 'topup'
        AND topup.total_in > item.paid_out_before
        AND topup.total_in - topup.g1c_in < item.paid_out
    WHERE item.kind = 'item'
)
SELECT
    item_purchase_id,
    topup_purchase_id,
    g1c,
    1.0 * price_cents * g1c / g1c_in AS cost_cents
FROM overlaps;
