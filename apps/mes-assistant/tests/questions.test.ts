import { test, expect } from "vitest";
import { answer, PRESETS, pct } from "@/lib/questions";
import { createHubClient, type HubClient } from "@/lib/hubClient";

const LINES = [{ id: "l3", name: "3번 라인 박스 포장" }];
const summary = (over: Record<string, unknown> = {}) => ({
  simulated: true, from: "2026-12-14T00:00:00Z", to: "2026-12-17T00:00:00Z", timezone: "Asia/Seoul",
  totals: { inspected: 120000, defects: 1500, defect_rate: 0.0125,
    by_category: { packaging: { count: 1300, rate: 0.010833 }, foreign: { count: 60, rate: 0.0005 },
      process: { count: 140, rate: 0.001167 }, other: { count: 0, rate: 0 } } },
  by_type: [
    { code: "packaging.seal", name_ko: "실링 불량", category: "packaging", count: 500, rate: 0.004167 },
    { code: "foreign.nonmetal", name_ko: "이물-비금속", category: "foreign", count: 30, rate: 0.00025 },
    { code: "foreign.hair", name_ko: "이물-모발", category: "foreign", count: 20, rate: 0.000167 },
  ],
  top: [], ...over,
});

function fakeClient(routes: Record<string, unknown>): HubClient {
  return {
    async get(path) {
      const key = Object.keys(routes).find((k) => path.startsWith(k))!;
      return { status: 200, body: routes[key], url: `https://hub${path}` };
    },
  };
}

test("presets are the four agreed questions", () => {
  expect(PRESETS.map((p) => p.id)).toEqual(["weekly_line", "foreign_spike", "top_defects", "line_compare"]);
});

test("pct rounds to two decimals", () => {
  expect(pct(0.010833)).toBe("1.08%");
  expect(pct(null)).toBe("-");
});

test("weekly line answer names packaging rate and top foreign types", async () => {
  const c = fakeClient({ "/api/v1/factories/f1/lines": { data: LINES }, "/api/v1/inspection-summaries": summary() });
  const a = await answer("weekly_line", { factoryId: "f1", lineId: "l3" }, c);
  expect(a.text).toContain("3번 라인 박스 포장");
  expect(a.text).toContain("포장 불량률은 1.08%");
  expect(a.text).toContain("이물 비율은 0.05%");
  expect(a.text).toContain("이물-비금속(30건)");
  expect(a.simulated).toBe(true);
  expect(a.calls.length).toBe(2);
});

test("empty period gives the no-data sentence", async () => {
  const c = fakeClient({ "/api/v1/factories/f1/lines": { data: LINES },
    "/api/v1/inspection-summaries": summary({ totals: { inspected: 0, defects: 0, defect_rate: null, by_category: {} }, by_type: [] }) });
  const a = await answer("weekly_line", { factoryId: "f1", lineId: "l3" }, c);
  expect(a.text).toBe("해당 기간에 수집된 검사 데이터가 없습니다.");
});

test("foreign spike finds the injected hour", async () => {
  const groups = Array.from({ length: 48 }, (_, i) => ({
    key: `2026-12-1${i < 24 ? 5 : 6}T${String(i % 24).padStart(2, "0")}:00`, label: "", inspected: 4000, defects: 40,
    defect_rate: 0.01, by_category: { packaging: 36, foreign: i === 30 ? 20 : 2, process: 2, other: 0 } }));
  const c = fakeClient({ "/api/v1/factories/f1/lines": { data: LINES }, "/api/v1/inspection-summaries": summary({ groups }) });
  const a = await answer("foreign_spike", { factoryId: "f1", lineId: "l3" }, c);
  expect(a.text).toContain("2026-12-16 06:00");
  expect(a.table).toHaveLength(1);
});

test("recorded calls never contain the API key", async () => {
  const fetcher = async () => Response.json({ data: LINES });
  const c = createHubClient("https://hub.example", "amp_live_secret123", fetcher as typeof fetch);
  const r = await c.get("/api/v1/factories/f1/lines");
  expect(JSON.stringify(r)).not.toContain("amp_live_secret123");
});
