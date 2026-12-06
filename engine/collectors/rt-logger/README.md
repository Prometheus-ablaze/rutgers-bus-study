# Rutgers bus position logger (Cloudflare Worker + D1)

Saves TripShot's public live bus feed (GTFS-realtime vehicle positions) about every 30 seconds, all day, every day. The data goes into a free Cloudflare D1 database. Download it later with `engine/adapters/realtime/fetch_rt_logs.py`.

## One-time setup (run in PowerShell, in this folder)

1. `npm install`
2. `npx wrangler login`: approve the sign-in in your browser.
3. `npx wrangler d1 create rutgers-rt`: copy the `database_id` it prints into `wrangler.toml`, in place of `REPLACE_WITH_DATABASE_ID`.
4. `npx wrangler d1 execute rutgers-rt --remote --file=schema.sql`: creates the table.
5. `npx wrangler secret put EXPORT_TOKEN`: type a long random password when asked. It protects the download endpoint. Put the same value in the project's `.env` as `RT_EXPORT_TOKEN=...`. Don't paste it into chat.
6. `npx wrangler deploy`: prints the Worker's address, `https://rutgers-rt-logger.<your-subdomain>.workers.dev`. Put it in `.env` as `RT_LOGGER_URL=...`.

## Check that it's running

Open `<RT_LOGGER_URL>/status` in a browser a few minutes after deploying. `minutes_since_last` should be 0 or 1, and `last_24h.ok` should keep growing. To watch it live: `npx wrangler tail`.

## Collect the data

From the project folder (`rutgers-bus-study`):

```
.venv\Scripts\python engine\adapters\realtime\fetch_rt_logs.py 2026-12-07 2026-12-11
```

This writes `data/systems/rutgers-nb/raw/rt/<date>.bin` (raw) and `data/systems/rutgers-nb/observed/positions/<date>.csv.gz`: one row per bus per snapshot, with trip, next stop, position, speed and timestamps.

## Limits and cost

- About 2,900 small rows a day, well inside D1's free tier. Check current limits at developers.cloudflare.com/d1/platform/pricing.
- Requests to TripShot: 2 a minute.
- If a minute's second poll is ever cut short, that minute still has its first poll.
- To stop logging: `npx wrangler delete`. That keeps the database. To delete the data as well: `npx wrangler d1 delete rutgers-rt`.
