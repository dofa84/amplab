import { test, expect, beforeEach } from "vitest";
import { pool, withClaims } from "@/lib/db";
import { seedDemo } from "@/lib/seed";
import { createVendor, changeVendorStatus, addContact, addContactLog, listVendors, getVendor } from "@/lib/vendors";
import { normalizeDomain, normalizeName } from "@/lib/normalize";
import { resetData } from "./helpers";

const op = <T,>(fn: Parameters<typeof withClaims<T>>[1]) => withClaims<T>({ app_role: "operator", email: "me@x" }, fn);
beforeEach(async () => { await resetData(); await seedDemo(); });

test("normalizeDomain strips scheme, www, path and case", () => {
  expect(normalizeDomain("https://www.Saige.ai/")).toBe("saige.ai");
  expect(normalizeDomain("saige.ai/usecase")).toBe("saige.ai");
  expect(normalizeDomain("")).toBeNull();
});

test("normalizeName drops company suffixes", () => {
  expect(normalizeName("(주)세이지")).toBe(normalizeName("세이지"));
  expect(normalizeName("Thermo Fisher Inc.")).toBe("thermofisher");
});

test("manual vendor is verified with a normalized domain", async () => {
  const id = await op((c) => createVendor(c, "me@x", { name: "Thermo Fisher", website: "https://www.ThermoFisher.com/kr" }));
  const v = (await pool.query("select source, verified, domain_norm, status from vendors where id=$1", [id])).rows[0];
  expect(v).toEqual({ source: "manual", verified: true, domain_norm: "thermofisher.com", status: "review" });
});

test("status change writes history and audit", async () => {
  const id = (await pool.query("select id from vendors where name='SAIGE'")).rows[0].id;
  await op((c) => changeVendorStatus(c, "me@x", id, "contacting"));
  expect((await pool.query("select status from vendors where id=$1", [id])).rows[0].status).toBe("contacting");
  const h = await pool.query("select from_status, to_status, changed_by from vendor_status_history where vendor_id=$1", [id]);
  expect(h.rows).toEqual([{ from_status: "promising", to_status: "contacting", changed_by: "me@x" }]);
  const a = await pool.query("select action from audit_logs");
  expect(a.rows).toEqual([{ action: "vendor.status" }]);
});

test("rejects an unknown status", async () => {
  const id = (await pool.query("select id from vendors where name='SAIGE'")).rows[0].id;
  await expect(op((c) => changeVendorStatus(c, "me@x", id, "bogus" as never))).rejects.toThrow();
});

test("vendor detail includes contacts and logs; list filters by status", async () => {
  const id = (await pool.query("select id from vendors where name='SAIGE'")).rows[0].id;
  await op((c) => addContact(c, id, { name: "홍길동", title: "영업팀장", email: "h@saige.ai" }));
  await op((c) => addContactLog(c, "me@x", id, { method: "email", body: "제휴 제안 메일 발송", next_action: "회신 확인" }));
  const d = await op((c) => getVendor(c, id));
  expect(d!.contacts).toHaveLength(1);
  expect(d!.logs[0].body).toBe("제휴 제안 메일 발송");
  const partners = await op((c) => listVendors(c, { status: "partner" }));
  expect(partners.map((v) => v.name)).toEqual(["Demo Vision"]);
});
