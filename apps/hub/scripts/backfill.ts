import { pool } from "../lib/db";
import { pullConnection } from "../lib/pull";

/** Backfill the last N days (default 30) for every connection, one day per call. */
async function main() {
  const days = Number(process.argv[2] ?? 30);
  const end = new Date(Math.floor(Date.now() / 3600_000) * 3600_000);
  const conns = (await pool.query("select id from connections")).rows;
  for (const { id } of conns) {
    for (let d = days; d > 0; d--) {
      const from = new Date(end.getTime() - d * 86400_000);
      const to = new Date(from.getTime() + 86400_000);
      const r = await pullConnection(id, from, to, { retryDelayMs: 0 });
      process.stdout.write(`${id} ${from.toISOString().slice(0, 10)} ${r.upserted}\n`);
    }
  }
  await pool.end();
}
main();
