-- Pasting the same page twice changes nothing: every row gets the same
-- occurrence number as before and hits the UNIQUE constraint.
-- With :keep_repeats = 1, numbering continues after the rows already stored.
INSERT INTO purchases (
    import_id, kind, item_id, method_id, bought_on,
    price_cents, g1c_in, g1c_out, occurrence
)
SELECT
    :import_id, new.kind, new.item_id, new.method_id, new.bought_on,
    new.price_cents, new.g1c_in, new.g1c_out,
    new.occurrence + CASE WHEN :keep_repeats = 0 THEN 0 ELSE (
        SELECT COALESCE(MAX(old.occurrence), 0)
        FROM purchases AS old
        WHERE old.bought_on = new.bought_on
          AND old.item_id = new.item_id
          AND old.method_id = new.method_id
          AND old.price_cents = new.price_cents
          AND old.g1c_in = new.g1c_in
          AND old.g1c_out = new.g1c_out
    ) END
FROM incoming_numbered AS new
WHERE true
ORDER BY new.line_no
ON CONFLICT DO NOTHING;
