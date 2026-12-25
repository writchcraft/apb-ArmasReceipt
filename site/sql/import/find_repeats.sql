-- Pasted lines that the ledger already holds.
SELECT new.line_no
FROM incoming_numbered AS new
JOIN purchases AS old
    USING (bought_on, item_id, method_id, price_cents, g1c_in, g1c_out, occurrence)
ORDER BY new.line_no;
