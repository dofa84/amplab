import { test, expect, beforeEach } from "vitest";
import { generateSummary } from "@/lib/simulator";
import { GET } from "@/app/api/mock-vendor/v1/summaries/route";
import { pool } from "@/lib/db";
import { seedDemo } from "@/lib/seed";
import { resetData } from "./helpers";

const base = { connectionId: "c1", lineIndex: 0 as const, productCode: "P-SNACK", periodStart: new Date("2026-12-01T00:00:00Z") };

test("generation is deterministic", () => {
  expect(generateSummary(base)).toEqual(generateSummary(base));
});

test("defects never exceed inspected", () => {
  for (let h = 0; h < 500; h++) {
    const s = generateSummary({ ...base, lineIndex: 2, periodStart: new Date(Date.UTC(2026, 11, 1, h)) });
    const sum = s.defects.reduce((a, d) => a + d.count, 0);
    expect(sum).toBeLessThanOrEqual(s.inspected);
    expect(s.inspected).toBeGreaterThanOrEqual(3000);
    expect(s.inspected).toBeLessThanOrEqual(4500);
  }
});

test("average packaging defect rate is between 0.5% and 2%", () => {
  let insp = 0, pkg = 0;
  for (let h = 0; h < 2000; h++) {
    const s = generateSummary({ ...base, periodStart: new Date(Date.UTC(2026, 9, 1, h)) });
    insp += s.inspected;
    pkg += s.defects.filter((d) => ["SEAL_DEF", "PRINT_DEF", "LABEL_MISS", "DATE_OCR", "DENT", "MICRO_CRACK"].includes(d.code))
      .reduce((a, d) => a + d.count, 0);
  }
  const rate = pkg / insp;
  expect(rate).toBeGreaterThan(0.005);
  expect(rate).toBeLessThan(0.02);
});

test("line 3 has occasional foreign-matter spikes", () => {
  const fm = (li: 0 | 2) => Array.from({ length: 300 }, (_, h) =>
    generateSummary({ ...base, lineIndex: li, periodStart: new Date(Date.UTC(2026, 11, 1, h)) })
      .defects.filter((d) => d.code.startsWith("FM_")).reduce((a, d) => a + d.count, 0) );
  expect(Math.max(...fm(2))).toBeGreaterThan(Math.max(...fm(0)) * 2);
});

describe_route();
function describe_route() {
  beforeEach(resetData);
  test("mock vendor rejects a wrong secret", async () => {
    await seedDemo();
    const conn = (await pool.query("select id from connections")).rows[0].id;
    const res = await GET(new Request(`http://x/api/mock-vendor/v1/summaries?connection=${conn}&from=2026-12-01T00:00:00Z&to=2026-12-01T02:00:00Z`,
      { headers: { "x-api-key": "bad", "x-api-secret": "bad" } }));
    expect(res.status).toBe(401);
  });
}
