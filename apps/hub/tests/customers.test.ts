import { test, expect, beforeEach } from "vitest";
import { pool, withClaims } from "@/lib/db";
import {
  STAGES, createCustomer, updateCustomer, changeCustomerStage, setCustomerContact, addCustomerLog,
  addCustomerVendor, removeCustomerVendor, getCustomer, listCustomers,
} from "@/lib/customers";
import { createVendor, changeVendorStatus } from "@/lib/vendors";
import { resetData, makeTenant } from "./helpers";

beforeEach(async () => { await resetData(); await makeTenant("판틀(운영)", "operator"); });
const op = <T,>(fn: Parameters<typeof withClaims<T>>[1]) => withClaims<T>({ app_role: "operator", email: "a@b.c" }, fn);

test("stages follow the funnel order MQL → SAL → SQL, then won/lost", () => {
  expect(STAGES).toEqual(["mql", "sal", "sql", "won", "lost"]);
});

test("create starts at MQL; duplicate name (normalized) is rejected; name is required", async () => {
  const id = await op((c) => createCustomer(c, "a", { name: "가나식품(주)", main_items: "냉동만두, 김치" }));
  const cu = await op((c) => getCustomer(c, id));
  expect(cu).toMatchObject({ name: "가나식품(주)", stage: "mql", main_items: "냉동만두, 김치" });
  await expect(op((c) => createCustomer(c, "a", { name: "가나 식품" }))).rejects.toThrow("이미");
  await expect(op((c) => createCustomer(c, "a", { name: " " }))).rejects.toThrow();
});

test("stage change writes history; invalid stage rejected", async () => {
  const id = await op((c) => createCustomer(c, "a", { name: "가나식품" }));
  await op((c) => changeCustomerStage(c, "a@b.c", id, "sal"));
  await op((c) => changeCustomerStage(c, "a@b.c", id, "sql"));
  await expect(op((c) => changeCustomerStage(c, "a", id, "zzz" as never))).rejects.toThrow();
  const cu = (await op((c) => getCustomer(c, id)))!;
  expect(cu.stage).toBe("sql");
  expect(cu.history.map((h) => `${h.from_stage}>${h.to_stage}`)).toEqual(["sal>sql", "mql>sal"]);
});

test("exactly two key-contact slots; saving empty clears a slot; slot 3 rejected", async () => {
  const id = await op((c) => createCustomer(c, "a", { name: "가나식품" }));
  await op((c) => setCustomerContact(c, id, 1, { name: "김품질", title: "품질팀장", email: "q@gana.kr" }));
  await op((c) => setCustomerContact(c, id, 2, { name: "이생산", title: "생산팀장" }));
  await op((c) => setCustomerContact(c, id, 1, { name: "박품질", title: "QA 이사" }));
  let cu = (await op((c) => getCustomer(c, id)))!;
  expect(cu.contacts.map((p) => [p.slot, p.name])).toEqual([[1, "박품질"], [2, "이생산"]]);
  await op((c) => setCustomerContact(c, id, 2, {}));
  cu = (await op((c) => getCustomer(c, id)))!;
  expect(cu.contacts).toHaveLength(1);
  await expect(op((c) => setCustomerContact(c, id, 3 as never, { name: "x" }))).rejects.toThrow();
});

test("contact history requires a body and lists newest first", async () => {
  const id = await op((c) => createCustomer(c, "a", { name: "가나식품" }));
  await op((c) => addCustomerLog(c, "a@b.c", id, { method: "call", body: "첫 통화" }));
  await op((c) => addCustomerLog(c, "a@b.c", id, { method: "meeting", body: "현장 미팅", next_action: "데모", next_action_due: "2026-12-20" }));
  await expect(op((c) => addCustomerLog(c, "a", id, { body: "  " }))).rejects.toThrow();
  const cu = (await op((c) => getCustomer(c, id)))!;
  expect(cu.logs.map((l) => l.body)).toEqual(["현장 미팅", "첫 통화"]);
  expect(cu.logs[0]).toMatchObject({ next_action: "데모", author_email: "a@b.c" });
});

test("customer vendors are matched against 벤더사 관리: exact, partial, none", async () => {
  const saige = await op((c) => createVendor(c, "a", { name: "SAIGE", website: "https://saige.ai" }));
  await op((c) => changeVendorStatus(c, "a", saige, "promising"));
  const id = await op((c) => createCustomer(c, "a", { name: "가나식품" }));
  await op((c) => addCustomerVendor(c, "a", id, "saige"));
  await op((c) => addCustomerVendor(c, "a", id, "SAIGE 코리아"));
  await op((c) => addCustomerVendor(c, "a", id, "모르는업체"));
  await op((c) => addCustomerVendor(c, "a", id, "saige")); // duplicate ignored
  const cu = (await op((c) => getCustomer(c, id)))!;
  expect(cu.vendors.map((v) => [v.vendor_name, v.match?.kind ?? null, v.match?.status ?? null])).toEqual([
    ["saige", "exact", "promising"], ["SAIGE 코리아", "partial", "promising"], ["모르는업체", null, null],
  ]);
  expect(cu.vendors[0].match?.vendor_id).toBe(saige);
  await op((c) => removeCustomerVendor(c, "a", cu.vendors[2].id));
  expect((await op((c) => getCustomer(c, id)))!.vendors).toHaveLength(2);
});

test("short names do not partially match (avoid false positives)", async () => {
  await op((c) => createVendor(c, "a", { name: "LG" }));
  const id = await op((c) => createCustomer(c, "a", { name: "가나식품" }));
  await op((c) => addCustomerVendor(c, "a", id, "LG화학 협력사 OLGA"));
  expect((await op((c) => getCustomer(c, id)))!.vendors[0].match).toBeNull();
});

test("list filters by stage and search, with counts", async () => {
  const a = await op((c) => createCustomer(c, "a", { name: "가나식품", main_items: "만두" }));
  await op((c) => createCustomer(c, "a", { name: "다라제과", main_items: "과자" }));
  await op((c) => changeCustomerStage(c, "a", a, "sal"));
  await op((c) => setCustomerContact(c, a, 1, { name: "김품질" }));
  await op((c) => createVendor(c, "a", { name: "SAIGE" }));
  await op((c) => addCustomerVendor(c, "a", a, "SAIGE"));
  await op((c) => addCustomerVendor(c, "a", a, "모름"));
  const all = await op((c) => listCustomers(c, {}));
  expect(all).toHaveLength(2);
  const sal = await op((c) => listCustomers(c, { stage: "sal" }));
  expect(sal.map((x) => x.name)).toEqual(["가나식품"]);
  expect(sal[0]).toMatchObject({ contact1: "김품질", vendor_count: 2, matched_count: 1 });
  expect((await op((c) => listCustomers(c, { q: "과자" }))).map((x) => x.name)).toEqual(["다라제과"]);
  await op((c) => updateCustomer(c, "a", a, { name: "가나식품", main_items: "만두, 김치" }));
  expect((await op((c) => getCustomer(c, a)))!.main_items).toBe("만두, 김치");
  expect((await pool.query("select count(*)::int n from audit_logs where action like 'customer.%'")).rows[0].n).toBeGreaterThan(0);
});
