import { test, expect, beforeEach } from "vitest";
import { pool } from "@/lib/db";
import { seedDemo } from "@/lib/seed";
import { pullConnection, mockVendorFetch, type Fetcher } from "@/lib/pull";
import { mapDefectCode } from "@/lib/defects";
import { resetData } from "./helpers";

let conn: string;
const from = new Date("2026-12-01T00:00:00Z");
const to = new Date("2026-12-01T02:00:00Z");
beforeEach(async () => {
  await resetData();
  await seedDemo();
  conn = (await pool.query("select id from connections")).rows[0].id;
});
const count = async (t: string) => (await pool.query(`select count(*)::int n from ${t}`)).rows[0].n;

test("pull stores simulated summaries with mapped defects", async () => {
  const r = await pullConnection(conn, from, to, { retryDelayMs: 0 });
  expect(r).toEqual({ ok: true, upserted: 12 });
  const s = await pool.query("select bool_and(simulated) all_sim from inspection_summaries");
  expect(s.rows[0].all_sim).toBe(true);
  const codes = await pool.query("select distinct defect_code from inspection_summary_defects");
  expect(codes.rows.map((x) => x.defect_code)).toContain("packaging.seal");
  const c = await pool.query("select status, last_received_at from connections where id=$1", [conn]);
  expect(c.rows[0].status).toBe("ok");
  expect(c.rows[0].last_received_at).not.toBeNull();
});

test("pulling the same window twice does not duplicate summaries", async () => {
  await pullConnection(conn, from, to, { retryDelayMs: 0 });
  const d1 = await count("inspection_summary_defects");
  await pullConnection(conn, from, to, { retryDelayMs: 0 });
  expect(await count("inspection_summaries")).toBe(12);
  expect(await count("inspection_summary_defects")).toBe(d1);
});

test("unmapped vendor code is stored as 'other' with the raw code kept", async () => {
  const fetcher: Fetcher = async () => Response.json({ data: [{
    line_ref: "L1", product_code: "P-SNACK", period_start: from.toISOString(),
    period_end: new Date(+from + 3600_000).toISOString(), inspected: 100, defects: [{ code: "XYZ", count: 2 }] }] });
  await pullConnection(conn, from, to, { fetcher, retryDelayMs: 0 });
  const d = await pool.query("select defect_code, vendor_raw_code, count from inspection_summary_defects");
  expect(d.rows).toEqual([{ defect_code: "other", vendor_raw_code: "XYZ", count: 2 }]);
});

test("mapDefectCode falls back to other", async () => {
  const v = (await pool.query("select id from vendors where name='Demo Vision'")).rows[0].id;
  expect(await mapDefectCode(v, "FM_METAL")).toBe("foreign.metal");
  expect(await mapDefectCode(v, "NOPE")).toBe("other");
});

test("two failures then success logs three calls and ends ok", async () => {
  let n = 0;
  const fetcher: Fetcher = async (url, init) => (++n <= 2 ? new Response("boom", { status: 500 }) : mockVendorFetch(url, init));
  const r = await pullConnection(conn, from, to, { fetcher, retryDelayMs: 0 });
  expect(r.ok).toBe(true);
  const logs = await pool.query("select ok from connection_call_logs order by id");
  expect(logs.rows.map((x) => x.ok)).toEqual([false, false, true]);
});

test("four failures mark the connection as error", async () => {
  const fetcher: Fetcher = async () => { throw new Error("network down"); };
  const r = await pullConnection(conn, from, to, { fetcher, retryDelayMs: 0 });
  expect(r).toEqual({ ok: false, upserted: 0 });
  expect(await count("connection_call_logs")).toBe(4);
  const c = await pool.query("select status, last_error from connections where id=$1", [conn]);
  expect(c.rows[0]).toEqual({ status: "error", last_error: "network down" });
});
