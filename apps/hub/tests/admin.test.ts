import { test, expect, beforeEach } from "vitest";
import { pool } from "@/lib/db";
import { POST as seed } from "@/app/api/admin/seed/route";
import { POST as backfill } from "@/app/api/admin/backfill/route";
import { resetData } from "./helpers";

beforeEach(async () => { await resetData(); process.env.CRON_SECRET = "s3cret"; });
const req = (url: string, auth?: string, body?: unknown) =>
  new Request(url, { method: "POST", headers: { ...(auth ? { authorization: `Bearer ${auth}` } : {}), "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined });

test("admin endpoints reject a wrong secret", async () => {
  expect((await seed(req("http://x/api/admin/seed", "nope"))).status).toBe(401);
  expect((await backfill(req("http://x/api/admin/backfill?day=1"))).status).toBe(401);
});

test("seed registers the operator and returns the Pantl key once", async () => {
  const r = await (await seed(req("http://x/api/admin/seed", "s3cret", { adminEmail: "Boss@Example.com" }))).json();
  expect(r.apiKeyPlaintext).toMatch(/^amp_live_/);
  const again = await (await seed(req("http://x/api/admin/seed", "s3cret", {}))).json();
  expect(again.apiKeyPlaintext).toBeNull();
  const ops = await pool.query("select email, role from operator_users");
  expect(ops.rows).toEqual([{ email: "boss@example.com", role: "admin" }]);
});

test("backfill pulls one day for each connection", async () => {
  await seed(req("http://x/api/admin/seed", "s3cret", {}));
  const res = await backfill(req("http://x/api/admin/backfill?day=2", "s3cret"));
  const body = await res.json();
  expect(body.results[0]).toMatchObject({ ok: true, upserted: 144 });
  expect((await backfill(req("http://x/api/admin/backfill?day=99", "s3cret"))).status).toBe(400);
});
