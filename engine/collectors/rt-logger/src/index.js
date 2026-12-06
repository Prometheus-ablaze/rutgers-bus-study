/* Rutgers bus position logger (Cloudflare Worker + D1).
 *
 * Every minute a cron trigger fetches TripShot's public GTFS-realtime vehicle-position feed twice
 * (at :00 and about :28) and stores the raw protobuf bytes, untouched, in D1. Decoding happens later
 * on your PC (engine/adapters/realtime/fetch_rt_logs.py), so the Worker uses almost no CPU.
 *
 * Endpoints
 *   GET /status                      last snapshot time and counts (no auth, no data)
 *   GET /export?from=<ms>&to=<ms>    raw snapshots in a window of at most 1 hour.
 *                                    Needs header  Authorization: Bearer <EXPORT_TOKEN>
 *   Binary format: repeated [fetched_at u64 ms][http_status u32][length u32][bytes], big-endian.
 */
const SECOND_POLL_DELAY_MS = 28000;

async function poll(env) {
  const at = Date.now();
  let status = 0, bytes = null;
  try {
    const res = await fetch(env.FEED_URL, {
      headers: { 'User-Agent': 'rutgers-bus-study-logger (research, 2 requests/min)' },
      cf: { cacheTtl: 0 },
    });
    status = res.status;
    if (res.ok) bytes = new Uint8Array(await res.arrayBuffer());
  } catch (e) {
    status = -1;
  }
  await env.DB.prepare('INSERT INTO snapshots (fetched_at, http_status, bytes) VALUES (?, ?, ?)')
    .bind(at, status, bytes)
    .run();
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function toBytes(v) {
  if (v == null) return new Uint8Array(0);
  if (v instanceof Uint8Array) return v;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  return Uint8Array.from(v); // D1 may return BLOBs as arrays of numbers
}

export default {
  async scheduled(event, env, ctx) {
    await poll(env);
    await sleep(SECOND_POLL_DELAY_MS);
    await poll(env);
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/status') {
      const since = Date.now() - 24 * 3600 * 1000;
      const row = await env.DB.prepare(
        'SELECT COUNT(*) AS n, SUM(http_status = 200) AS ok, MAX(fetched_at) AS last FROM snapshots WHERE fetched_at >= ?'
      ).bind(since).first();
      const total = await env.DB.prepare('SELECT COUNT(*) AS n, MIN(fetched_at) AS first FROM snapshots').first();
      return Response.json({
        now: new Date().toISOString(),
        last_snapshot: row.last ? new Date(row.last).toISOString() : null,
        minutes_since_last: row.last ? Math.round((Date.now() - row.last) / 60000) : null,
        last_24h: { snapshots: row.n, ok: row.ok || 0 },
        all_time: { snapshots: total.n, since: total.first ? new Date(total.first).toISOString() : null },
      });
    }
    if (url.pathname === '/export') {
      const auth = request.headers.get('Authorization') || '';
      if (!env.EXPORT_TOKEN || auth !== `Bearer ${env.EXPORT_TOKEN}`) return new Response('Unauthorized', { status: 401 });
      const from = Number(url.searchParams.get('from')), to = Number(url.searchParams.get('to'));
      if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 3600 * 1000) {
        return new Response('Give from and to in epoch milliseconds, at most 1 hour apart.', { status: 400 });
      }
      const { results } = await env.DB.prepare(
        'SELECT fetched_at, http_status, bytes FROM snapshots WHERE fetched_at >= ? AND fetched_at < ? ORDER BY fetched_at'
      ).bind(from, to).all();
      const parts = results.map(r => toBytes(r.bytes));
      const out = new Uint8Array(parts.reduce((a, p) => a + 16 + p.length, 0));
      const dv = new DataView(out.buffer);
      let o = 0;
      results.forEach((r, i) => {
        dv.setBigUint64(o, BigInt(r.fetched_at)); dv.setInt32(o + 8, r.http_status); dv.setUint32(o + 12, parts[i].length);
        out.set(parts[i], o + 16); o += 16 + parts[i].length;
      });
      return new Response(out, { headers: { 'Content-Type': 'application/octet-stream', 'X-Snapshots': String(results.length) } });
    }
    return new Response('Rutgers bus position logger. See /status.', { status: 404 });
  },
};
