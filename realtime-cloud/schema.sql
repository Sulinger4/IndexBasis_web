CREATE TABLE IF NOT EXISTS latest_snapshot (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    quote_ms INTEGER NOT NULL,
    market_date TEXT NOT NULL,
    payload TEXT NOT NULL
);
