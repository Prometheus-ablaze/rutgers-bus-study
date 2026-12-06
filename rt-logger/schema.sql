CREATE TABLE IF NOT EXISTS snapshots (
  id INTEGER PRIMARY KEY,
  fetched_at INTEGER NOT NULL,   -- epoch milliseconds when the Worker fetched the feed
  http_status INTEGER NOT NULL,  -- 200 = ok, -1 = network error
  bytes BLOB                     -- raw GTFS-realtime protobuf (null when the fetch failed)
);
CREATE INDEX IF NOT EXISTS snapshots_fetched_at ON snapshots (fetched_at);
