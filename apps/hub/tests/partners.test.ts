import { test, expect, beforeEach } from "vitest";
import { pool, withClaims } from "@/lib/db";
import { seedDemo } from "@/lib/seed";
import { pullConnection } from "@/lib/pull";
import { createVendorApi, moveVendorApiStage, rotateCredentials, listConnections, createConnection, listPartnerVendors } from "@/lib/partners";
import { resetData } from "./helpers";

const op = <T,>(fn: Parameters<typeof withClaims<T>>[1]) => withClaims<T>({ app_role: "operator", email: "me@x" }, fn);
let dv: string, saige: string, conn: string;
beforeEach(async () => {
  await resetData(); await seedDemo();
  dv = (await pool.query("select id from vendors where name='Demo Vision'")).rows[0].id;
  saige = (await pool.query("select id from vendors where name='SAIGE'")).rows[0].id;
  conn = (await pool.query("select id from connections")).rows[0].id;
});

test("only partner vendors are listed", async () => {
  const v = await op((c) => listPartnerVendors(c));
  expect(v.map((x) => x.name)).toEqual(["Demo Vision"]);
  expect(v[0].apis.map((a) => a.stage).sort()).toEqual(["backlog", "dev", "done"]);
});

test("cannot add an API to a vendor that is not a partner", async () => {
  await expect(op((c) => createVendorApi(c, "me@x", saige, { name: "x" }))).rejects.toThrow(/협력 중/);
});

test("API stage moves between backlog, dev and done", async () => {
  const id = await op((c) => createVendorApi(c, "me@x", dv, { name: "재고 API" }));
  await op((c) => moveVendorApiStage(c, "me@x", id, "dev"));
  expect((await pool.query("select stage from vendor_apis where id=$1", [id])).rows[0].stage).toBe("dev");
  await expect(op((c) => moveVendorApiStage(c, "me@x", id, "nope" as never))).rejects.toThrow();
});

test("rotated credentials are stored encrypted with new last4", async () => {
  await op((c) => rotateCredentials(c, "me@x", conn, { apiKey: "newkey_ABCD", secret: "newsecret_WXYZ" }));
  const r = (await pool.query("select * from connection_credentials where connection_id=$1", [conn])).rows[0];
  expect(JSON.stringify(r)).not.toContain("newkey_ABCD");
  expect(JSON.stringify(r)).not.toContain("newsecret_WXYZ");
  expect([r.last4_key, r.last4_secret]).toEqual(["ABCD", "WXYZ"]);
});

test("connection listing never exposes secrets and carries call stats", async () => {
  await pullConnection(conn, new Date("2026-12-01T00:00:00Z"), new Date("2026-12-01T01:00:00Z"), { retryDelayMs: 0 });
  const rows = await op((c) => listConnections(c, dv));
  const s = JSON.stringify(rows);
  expect(s).not.toMatch(/_enc|dvk_|dvs_/);
  expect(rows[0].key_masked).toMatch(/^••••.{4}$/);
  expect(rows[0].calls_7d.reduce((a, d) => a + d.calls, 0)).toBe(1);
});

test("new connection starts disconnected", async () => {
  const factory = (await pool.query("select id from factories")).rows[0].id;
  const api = (await pool.query("select id from vendor_apis where name='실시간 알림 Webhook'")).rows[0].id;
  const id = await op((c) => createConnection(c, "me@x", { vendorApiId: api, factoryId: factory, environment: "sandbox" }));
  const r = (await pool.query("select status, simulated, environment from connections where id=$1", [id])).rows[0];
  expect(r).toEqual({ status: "disconnected", simulated: false, environment: "sandbox" });
});
