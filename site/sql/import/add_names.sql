INSERT INTO items (name)
SELECT DISTINCT item FROM incoming WHERE true
ON CONFLICT (name) DO NOTHING;

INSERT INTO payment_methods (name)
SELECT DISTINCT method FROM incoming WHERE true
ON CONFLICT (name) DO NOTHING;
