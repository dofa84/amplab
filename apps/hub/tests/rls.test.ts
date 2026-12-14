import { test, expect, beforeEach } from "vitest";
import { pool } from "@/lib/db";
import { asClaims, resetData, makeTenant } from "./helpers";

let a: string, b: string;
beforeEach(async () => {
  await resetData();
  a = await makeTenant("A"); b = await makeTenant("B");
  await pool.query("insert into factories(tenant_id, name) values ($1,'FA'),($2,'FB')", [a, b]);
});

test("api key sees only its own tenant's factories", async () => {
  const r = await asClaims({ app_role: "api_key", tenant_id: a }, "select name from factories");
  expect(r.rows.map((x) => x.name)).toEqual(["FA"]);
});

test("operator sees all tenants", async () => {
  const r = await asClaims({ app_role: "operator" }, "select name from factories order by name");
  expect(r.rows.map((x) => x.name)).toEqual(["FA", "FB"]);
});

test("anonymous sees nothing", async () => {
  const r = await asClaims(null, "select name from factories");
  expect(r.rowCount).toBe(0);
});

test("api key cannot write vendors", async () => {
  await expect(
    asClaims({ app_role: "api_key", tenant_id: a }, "insert into vendors(tenant_id, name) values ($1,'x')", [a]),
  ).rejects.toThrow();
});

test("defect types are readable by api keys", async () => {
  const r = await asClaims({ app_role: "api_key", tenant_id: a }, "select code from defect_types where code='foreign.metal'");
  expect(r.rowCount).toBe(1);
});
