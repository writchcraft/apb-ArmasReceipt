-- Money is stored in whole cents and G1C in whole credits, so totals never
-- pick up floating-point rounding errors.

CREATE TABLE items (
    item_id INTEGER PRIMARY KEY,
    name    TEXT NOT NULL UNIQUE
) STRICT;

CREATE TABLE payment_methods (
    method_id INTEGER PRIMARY KEY,
    name      TEXT NOT NULL UNIQUE
) STRICT;

-- One row per paste, so a paste can be undone.
CREATE TABLE imports (
    import_id   INTEGER PRIMARY KEY,
    imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE purchases (
    purchase_id INTEGER PRIMARY KEY,
    import_id   INTEGER NOT NULL REFERENCES imports (import_id),
    kind        TEXT    NOT NULL,
    item_id     INTEGER NOT NULL REFERENCES items (item_id),
    method_id   INTEGER NOT NULL REFERENCES payment_methods (method_id),
    bought_on   TEXT    NOT NULL CHECK (bought_on IS date(bought_on)),
    price_cents INTEGER NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
    g1c_in      INTEGER NOT NULL DEFAULT 0 CHECK (g1c_in >= 0),
    g1c_out     INTEGER NOT NULL DEFAULT 0 CHECK (g1c_out >= 0),

    -- The history page has no order number. Two identical purchases on one day
    -- are told apart by counting them: 1, 2, 3...
    occurrence  INTEGER NOT NULL CHECK (occurrence >= 1),

    CHECK (
        (kind = 'topup' AND g1c_in > 0 AND g1c_out = 0)     -- money for G1C
        OR (kind = 'item' AND price_cents = 0 AND g1c_in = 0) -- G1C for an item
        OR (kind = 'cash' AND g1c_in = 0 AND g1c_out = 0)   -- money for an item
    ),
    UNIQUE (bought_on, item_id, method_id, price_cents, g1c_in, g1c_out, occurrence)
) STRICT;

CREATE INDEX purchases_by_kind_and_date ON purchases (kind, bought_on);

-- Pasted rows wait here until they have been compared with the ledger.
CREATE TABLE incoming (
    line_no     INTEGER PRIMARY KEY,
    kind        TEXT    NOT NULL,
    item        TEXT    NOT NULL,
    method      TEXT    NOT NULL,
    bought_on   TEXT    NOT NULL,
    price_cents INTEGER NOT NULL,
    g1c_in      INTEGER NOT NULL,
    g1c_out     INTEGER NOT NULL
) STRICT;

CREATE VIEW incoming_numbered AS
SELECT
    incoming.line_no,
    incoming.kind,
    items.item_id,
    payment_methods.method_id,
    incoming.bought_on,
    incoming.price_cents,
    incoming.g1c_in,
    incoming.g1c_out,
    ROW_NUMBER() OVER (
        PARTITION BY
            incoming.bought_on, incoming.item, incoming.method,
            incoming.price_cents, incoming.g1c_in, incoming.g1c_out
        ORDER BY incoming.line_no
    ) AS occurrence
FROM incoming
JOIN items ON items.name = incoming.item
JOIN payment_methods ON payment_methods.name = incoming.method;

PRAGMA user_version = 1;
