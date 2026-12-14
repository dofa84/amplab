import type { HubClient, HubResponse } from "./hubClient";

export type PresetId = "weekly_line" | "foreign_spike" | "top_defects" | "line_compare";
export const PRESETS: { id: PresetId; label: string; needsLine: boolean }[] = [
  { id: "weekly_line", label: "이번 주 {라인}의 포장 불량률과 주요 이물 종류는?", needsLine: true },
  { id: "foreign_spike", label: "최근 7일 {라인}에서 이물이 급증한 시간대가 있었나?", needsLine: true },
  { id: "top_defects", label: "이번 주 공장 전체 불량 유형 Top 5는?", needsLine: false },
  { id: "line_compare", label: "이번 주 라인별 불량률 비교", needsLine: false },
];

export type Row = Record<string, string | number>;
export type Answer = { question: string; text: string; table: Row[]; chart?: { x: string; y: number }[];
  calls: { method: string; url: string; status: number; body: unknown }[]; simulated: boolean };
type Params = { factoryId: string; lineId?: string; from?: string; to?: string };

type TypeRow = { code: string; name_ko: string; category: string; count: number; rate: number | null };
type Summary = { simulated: boolean; totals: { inspected: number; defects: number; defect_rate: number | null;
  by_category: Record<string, { count: number; rate: number | null }> }; by_type: TypeRow[]; top?: TypeRow[];
  groups?: { key: string; label: string; inspected: number; defects: number; defect_rate: number | null; by_category: Record<string, number> }[] };

export const pct = (r: number | null | undefined) => (r === null || r === undefined ? "-" : `${(r * 100).toFixed(2)}%`);
const NO_DATA = "해당 기간에 수집된 검사 데이터가 없습니다.";

export async function answer(id: PresetId, p: Params, client: HubClient): Promise<Answer> {
  const calls: Answer["calls"] = [];
  const get = async (path: string, params?: Record<string, string | undefined>) => {
    const r: HubResponse = await client.get(path, params);
    calls.push({ method: "GET", url: r.url, status: r.status, body: r.body });
    if (r.status !== 200) throw new Error(`허브 API 오류 (${r.status})`);
    return r.body;
  };
  const lines = ((await get(`/api/v1/factories/${p.factoryId}/lines`)) as { data: { id: string; name: string }[] }).data;
  const lineName = lines.find((l) => l.id === p.lineId)?.name ?? "공장 전체";
  const question = PRESETS.find((x) => x.id === id)!.label.replace("{라인}", lineName);
  const base = { factory_id: p.factoryId, from: p.from, to: p.to };
  const done = (text: string, table: Row[], simulated: boolean, chart?: Answer["chart"]): Answer =>
    ({ question, text, table, chart, calls, simulated });

  if (id === "weekly_line") {
    const s = (await get("/api/v1/inspection-summaries", { ...base, line_id: p.lineId })) as Summary;
    if (!s.totals.inspected) return done(NO_DATA, [], s.simulated);
    const fm = s.by_type.filter((t) => t.category === "foreign").slice(0, 2);
    const fmText = fm.length ? `주요 이물은 ${fm.map((t) => `${t.name_ko}(${t.count}건)`).join(", ")}입니다.` : "이물은 검출되지 않았습니다.";
    return done(
      `이번 주 ${lineName}에서 ${s.totals.inspected.toLocaleString("ko-KR")}개를 검사해 포장 불량률은 ${pct(s.totals.by_category.packaging?.rate)}, 이물 비율은 ${pct(s.totals.by_category.foreign?.rate)}입니다. ${fmText}`,
      s.by_type.map((t) => ({ 유형: t.name_ko, 건수: t.count, 비율: pct(t.rate) })), s.simulated);
  }

  if (id === "foreign_spike") {
    const from = p.from ?? new Date(Date.now() - 7 * 86400_000).toISOString();
    const s = (await get("/api/v1/inspection-summaries", { ...base, from, line_id: p.lineId, group_by: "hour" })) as Summary;
    const g = (s.groups ?? []).filter((x) => x.inspected > 0).map((x) => ({ ...x, fr: (x.by_category.foreign ?? 0) / x.inspected }));
    if (!g.length) return done(NO_DATA, [], s.simulated);
    const sorted = g.map((x) => x.fr).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] || sorted.reduce((a, b) => a + b, 0) / sorted.length;
    const spikes = g.filter((x) => median > 0 && x.fr >= median * 5).sort((a, b) => b.fr - a.fr);
    const chart = g.map((x) => ({ x: x.key.replace("T", " "), y: Number((x.fr * 100).toFixed(3)) }));
    if (!spikes.length) return done(`최근 7일 ${lineName}의 시간대별 이물 비율은 평소(중앙값 ${pct(median)}) 범위 안에 있었습니다.`, [], s.simulated, chart);
    const top = spikes.slice(0, 3).map((x) => `${x.key.replace("T", " ")}(${pct(x.fr)})`).join(", ");
    return done(
      `네. 최근 7일 ${lineName}에서 이물 비율이 평소(중앙값 ${pct(median)})의 5배를 넘은 시간대가 ${spikes.length}곳 있었습니다: ${top}. 해당 시간대의 원료 로트와 설비 점검 이력을 확인해 보세요.`,
      spikes.map((x) => ({ 시간대: x.key.replace("T", " "), 검사수: x.inspected, 이물: x.by_category.foreign ?? 0, 이물비율: pct(x.fr) })),
      s.simulated, chart);
  }

  if (id === "top_defects") {
    const s = (await get("/api/v1/inspection-summaries", { ...base, top: "5" })) as Summary;
    if (!s.totals.inspected) return done(NO_DATA, [], s.simulated);
    const top = (s.top ?? s.by_type).slice(0, 5);
    return done(
      `이번 주 공장 전체 불량률은 ${pct(s.totals.defect_rate)}이고, 가장 많은 유형은 ${top[0].name_ko}(${top[0].count.toLocaleString("ko-KR")}건, ${pct(top[0].rate)})입니다.`,
      top.map((t, i) => ({ 순위: i + 1, 유형: t.name_ko, 건수: t.count, 비율: pct(t.rate) })), s.simulated,
      top.map((t) => ({ x: t.name_ko, y: t.count })));
  }

  const s = (await get("/api/v1/inspection-summaries", { ...base, group_by: "line" })) as Summary;
  const g = s.groups ?? [];
  if (!g.length) return done(NO_DATA, [], s.simulated);
  const worst = [...g].sort((a, b) => (b.defect_rate ?? 0) - (a.defect_rate ?? 0))[0];
  return done(
    `이번 주 불량률이 가장 높은 라인은 ${worst.label}(${pct(worst.defect_rate)})입니다.`,
    g.map((x) => ({ 라인: x.label, 검사수: x.inspected, 불량수: x.defects, 불량률: pct(x.defect_rate),
      포장: x.by_category.packaging ?? 0, 이물: x.by_category.foreign ?? 0 })),
    s.simulated, g.map((x) => ({ x: x.label, y: Number(((x.defect_rate ?? 0) * 100).toFixed(3)) })));
}
