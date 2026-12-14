import { test, expect, beforeEach } from "vitest";
import { pool, withClaims } from "@/lib/db";
import { parseVendorRows, importVendors, TEMPLATE_HEADERS } from "@/lib/vendorImport";
import { createVendor } from "@/lib/vendors";
import { resetData, makeTenant } from "./helpers";

beforeEach(resetData);
const op = <T,>(fn: Parameters<typeof withClaims<T>>[1]) => withClaims<T>({ app_role: "operator", email: "a@b.c" }, fn);

test("template headers start with the required company name", () => {
  expect(TEMPLATE_HEADERS[0]).toBe("업체명*");
});

test("parses Korean labels and comma lists; reports bad rows with the sheet row number", () => {
  const r = parseVendorRows([
    { "업체명*": "에이비전", "웹사이트": "https://a-vision.co.kr", "카테고리": "비전검사, 품질·검사", "산업": "식품",
      "연동 방식": "REST API", "접근 조건": "파트너 계약", "주요 제품": "X-ray 이물 검출기", "담당자 이메일": "kim@a.kr" },
    { "업체명*": "", "웹사이트": "x.com" },
    { "업체명*": "비전", "카테고리": "우주선" },
  ]);
  expect(r[0]).toMatchObject({ row: 2, input: { name: "에이비전", categories: ["vision", "quality"], industries: ["food"],
    integration_methods: ["rest"], access_condition: "partner" }, contact: { email: "kim@a.kr" } });
  expect(r[1]).toMatchObject({ row: 3, error: "업체명이 비어 있습니다" });
  expect(r[2].row).toBe(4);
  expect(r[2].error).toContain("우주선");
});

test("blank rows are skipped silently", () => {
  expect(parseVendorRows([{ "업체명*": " " , "웹사이트": "" }, {}])).toEqual([]);
});

test("import creates vendors + contacts, skips duplicates by domain/name (DB and within file), keeps going on errors", async () => {
  await makeTenant("판틀(운영)", "operator");
  await op((c) => createVendor(c, "a", { name: "기존업체", website: "https://old.co.kr" }));
  const parsed = parseVendorRows([
    { "업체명*": "새업체", "웹사이트": "new.co.kr", "담당자명": "김", "담당자 이메일": "k@new.co.kr" },
    { "업체명*": "다른이름", "웹사이트": "https://www.old.co.kr/about" },
    { "업체명*": "새 업체" },
    { "업체명*": "틀린행", "연동 방식": "텔레파시" },
  ]);
  const res = await op((c) => importVendors(c, "a@b.c", parsed));
  expect(res.created).toBe(1);
  expect(res.skipped).toBe(2);
  expect(res.failed).toBe(1);
  expect(res.results.map((x) => x.status)).toEqual(["created", "duplicate", "duplicate", "error"]);
  const names = (await pool.query("select name from vendors order by name")).rows.map((r) => r.name);
  expect(names).toEqual(["기존업체", "새업체"]);
  expect((await pool.query("select email from vendor_contacts")).rows).toEqual([{ email: "k@new.co.kr" }]);
});

test("import rejects more than 500 rows", async () => {
  await makeTenant("판틀(운영)", "operator");
  const rows = parseVendorRows(Array.from({ length: 501 }, (_, i) => ({ "업체명*": `업체${i}` })));
  await expect(op((c) => importVendors(c, "a", rows))).rejects.toThrow("500");
});

test("seeded demo vendors are detected as duplicates by name", async () => {
  const { seedDemo } = await import("@/lib/seed");
  await seedDemo({ adminEmail: "a@b.c" });
  const res = await op((c) => importVendors(c, "a", parseVendorRows([{ "업체명*": "Demo Vision" }, { "업체명*": "saige" }])));
  expect(res.results.map((x) => x.status)).toEqual(["duplicate", "duplicate"]);
});
