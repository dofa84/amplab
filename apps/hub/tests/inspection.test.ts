import { test, expect, beforeEach } from "vitest";
import { pool } from "@/lib/db";
import { seedDemo } from "@/lib/seed";
import { querySummaries, thisWeekKst } from "@/lib/inspection";
import { issueApiKey } from "@/lib/apiKeys";
import { GET as getSummaries } from "@/app/api/v1/inspection-summaries/route";
import { GET as getFactories } from "@/app/api/v1/factories/route";
import { resetData, makeTenant } from "./helpers";

let tenant: string, factory: string, line: string, product: string, conn: string, key: string;

async function addSummary(start: string, inspected: number, defects: [string, number][]) {
  const total = defects.reduce((a, [, n]) => a + n, 0);
  const sid = (await pool.query(
    `insert into inspection_summaries(tenant_id,factory_id,line_id,product_id,period_start,period_end,total_inspected,total_defects,connection_id,simulated)
     values ($1,$2,$3,$4,$5::timestamptz,$5::timestamptz + interval '1 hour',$6,$7,$8,true) returning id`,
    [tenant, factory, line, product, start, inspected, total, conn])).rows[0].id;
  for (const [code, n] of defects) {
    await pool.query("insert into inspection_summary_defects(summary_id,tenant_id,defect_code,count) values ($1,$2,$3,$4)", [sid, tenant, code, n]);
  }
}

beforeEach(async () => {
  await resetData();
  const s = await seedDemo();
  tenant = s.customerTenantId; key = s.apiKeyPlaintext!;
  factory = (await pool.query("select id from factories")).rows[0].id;
  line = (await pool.query("select id from lines order by name limit 1")).rows[0].id;
  product = (await pool.query("select id from products limit 1")).rows[0].id;
  conn = (await pool.query("select id from connections")).rows[0].id;
});

const range = { from: new Date("2026-12-01T00:00:00Z"), to: new Date("2026-12-02T00:00:00Z") };

test("rates use total inspected as the denominator", async () => {
  await addSummary("2026-12-01T03:00:00Z", 1000, [["packaging.seal", 10], ["foreign.metal", 1]]);
  const r = await querySummaries(tenant, { factoryId: factory, ...range });
  expect(r.totals.inspected).toBe(1000);
  expect(r.totals.defect_rate).toBe(0.011);
  expect(r.totals.by_category.packaging.rate).toBe(0.01);
  expect(r.totals.by_category.foreign.rate).toBe(0.001);
  expect(r.top[0].code).toBe("packaging.seal");
  expect(r.simulated).toBe(true);
});

test("an empty period returns null rates, not an error", async () => {
  const r = await querySummaries(tenant, { factoryId: factory, ...range });
  expect(r.totals.inspected).toBe(0);
  expect(r.totals.defect_rate).toBeNull();
  expect(r.by_type).toEqual([]);
});

test("day buckets follow KST midnight (15:00 UTC)", async () => {
  await addSummary("2026-12-01T14:00:00Z", 100, []); // 23:00 KST Dec 1
  await addSummary("2026-12-01T15:00:00Z", 100, []); // 00:00 KST Dec 2
  const r = await querySummaries(tenant, { factoryId: factory, ...range, groupBy: "day" });
  expect(r.groups!.map((g) => g.key)).toEqual(["2026-12-01", "2026-12-02"]);
});

test("this week starts Monday 00:00 KST", () => {
  const w = thisWeekKst(new Date("2026-12-17T03:00:00Z")); // Thu 12:00 KST
  expect(w.from.toISOString()).toBe("2026-12-13T15:00:00.000Z"); // Mon 00:00 KST
});

const req = (url: string, k?: string) => new Request(url, { headers: k ? { authorization: `Bearer ${k}` } : {} });

test("another tenant's key sees no data for this factory", async () => {
  await addSummary("2026-12-01T03:00:00Z", 1000, [["packaging.seal", 10]]);
  const other = await issueApiKey(await makeTenant("B"), "b", ["read:master", "read:inspection"]);
  const res = await getSummaries(req(`http://x/api/v1/inspection-summaries?factory_id=${factory}&from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z`, other.plaintext));
  expect(res.status).toBe(200);
  expect((await res.json()).totals.inspected).toBe(0);
});

test("REST returns this tenant's summary", async () => {
  await addSummary("2026-12-01T03:00:00Z", 1000, [["packaging.seal", 10]]);
  const res = await getSummaries(req(`http://x/api/v1/inspection-summaries?factory_id=${factory}&from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z`, key));
  const body = await res.json();
  expect(body.totals.inspected).toBe(1000);
  expect(body.simulated).toBe(true);
});

test("revoked key gets 401", async () => {
  await pool.query("update api_keys set revoked_at = now()");
  const res = await getFactories(req("http://x/api/v1/factories", key));
  expect(res.status).toBe(401);
});

test("key without read:inspection gets 403 on summaries", async () => {
  const m = await issueApiKey(tenant, "m", ["read:master"]);
  const res = await getSummaries(req(`http://x/api/v1/inspection-summaries?factory_id=${factory}`, m.plaintext));
  expect(res.status).toBe(403);
  const ok = await getFactories(req("http://x/api/v1/factories", m.plaintext));
  expect((await ok.json()).data).toHaveLength(1);
});
