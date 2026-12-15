import { test, expect, beforeEach } from "vitest";
import { withClaims } from "@/lib/db";
import { createVendor, addContact, getVendor } from "@/lib/vendors";
import { createCustomer, changeCustomerStage, setCustomerContact, addCustomerVendor, getCustomer, customersForVendor } from "@/lib/customers";
import { customerProposal, vendorProposal, mailtoHref } from "@/lib/proposals";
import { resetData, makeTenant } from "./helpers";

beforeEach(async () => { await resetData(); await makeTenant("판틀(운영)", "operator"); });
const op = <T,>(fn: Parameters<typeof withClaims<T>>[1]) => withClaims<T>({ app_role: "operator", email: "sales@pantl.test" }, fn);

async function fixture() {
  const saige = await op((c) => createVendor(c, "a", { name: "SAIGE", website: "https://saige.ai", main_products: "딥러닝 비전검사", integration_methods: ["rest"] }));
  await op((c) => addContact(c, saige, { name: "한담당", title: "사업개발", email: "biz@saige.test" }));
  await op((c) => addContact(c, saige, { name: "전화만", phone: "02-1" }));
  const gana = await op((c) => createCustomer(c, "a", { name: "가나푸드", main_items: "냉동만두, 냉동피자" }));
  await op((c) => changeCustomerStage(c, "a", gana, "sql"));
  await op((c) => setCustomerContact(c, gana, 1, { name: "박안전", title: "식품안전팀 과장", email: "safety@gana.test" }));
  await op((c) => setCustomerContact(c, gana, 2, { name: "최공장", title: "공장장" }));
  await op((c) => addCustomerVendor(c, "a", gana, "SAIGE"));
  const dara = await op((c) => createCustomer(c, "a", { name: "다라제과" }));
  await op((c) => addCustomerVendor(c, "a", dara, "SAIGE 코리아"));
  await op((c) => createCustomer(c, "a", { name: "무관식품" }));
  return { saige, gana, dara };
}

test("customersForVendor lists customers using the vendor, exact before partial", async () => {
  const { saige } = await fixture();
  const r = await op((c) => customersForVendor(c, saige));
  expect(r.map((x) => [x.name, x.kind, x.stage])).toEqual([["가나푸드", "exact", "sql"], ["다라제과", "partial", "mql"]]);
});

test("customer proposal: recipients with email only, body uses items, stage and the vendors they use", async () => {
  const { gana } = await fixture();
  const cu = (await op((c) => getCustomer(c, gana)))!;
  const p = customerProposal(cu, { senderEmail: "sales@pantl.test" });
  expect(p.to).toEqual([{ name: "박안전", email: "safety@gana.test" }]);
  expect(p.missing).toEqual(["최공장"]);
  expect(p.subject).toContain("가나푸드");
  expect(p.body).toContain("박안전 과장님");
  expect(p.body).toContain("냉동만두, 냉동피자");
  expect(p.body).toContain("SAIGE");
  expect(p.body).toContain("PoC"); // SQL stage → concrete pilot proposal
  expect(p.body).toContain("sales@pantl.test");
});

test("customer proposal differs by stage: MQL is an introduction", async () => {
  const { dara } = await fixture();
  const cu = (await op((c) => getCustomer(c, dara)))!;
  const p = customerProposal(cu, { senderEmail: "s@p" });
  expect(p.body).toContain("소개");
  expect(p.body).not.toContain("PoC");
  expect(p.to).toEqual([]);
  expect(p.body).toContain("담당자님"); // no contact name → generic greeting
});

test("vendor proposal mentions shared customers and asks for API integration", async () => {
  const { saige } = await fixture();
  const v = (await op((c) => getVendor(c, saige)))!;
  const shared = await op((c) => customersForVendor(c, saige));
  const p = vendorProposal(v, shared, { senderEmail: "sales@pantl.test" });
  expect(p.to).toEqual([{ name: "한담당", email: "biz@saige.test" }]);
  expect(p.missing).toEqual(["전화만"]);
  expect(p.subject).toContain("SAIGE");
  expect(p.body).toContain("2곳");
  expect(p.body).toContain("API");
  expect(p.body).not.toContain("가나푸드"); // customer names are not disclosed to a vendor
});

test("mailto encodes recipients, subject and body", () => {
  expect(mailtoHref([{ name: "a", email: "a@x.test" }, { name: "b", email: "b@x.test" }], "제목 1", "본문\n2"))
    .toBe("mailto:a@x.test,b@x.test?subject=%EC%A0%9C%EB%AA%A9%201&body=%EB%B3%B8%EB%AC%B8%0A2");
});
