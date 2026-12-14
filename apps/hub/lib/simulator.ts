/** Deterministic fake vision-inspection vendor ("Demo Vision"). */

export const LINE_PRODUCTS: Record<0 | 1 | 2, [string, string]> = {
  0: ["P-RAMEN-BAG", "P-SNACK"],
  1: ["P-RAMEN-CUP", "P-RICE"],
  2: ["P-DUMPLING", "P-SNACK"],
};

const PACKAGING: [string, number][] = [
  ["SEAL_DEF", 0.35], ["PRINT_DEF", 0.2], ["LABEL_MISS", 0.1], ["DATE_OCR", 0.15], ["DENT", 0.15], ["MICRO_CRACK", 0.05],
];
const FOREIGN: [string, number][] = [["FM_METAL", 0.2], ["FM_PLASTIC", 0.4], ["FM_HAIR", 0.3], ["FM_INSECT", 0.1]];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Expected value with stochastic rounding, so small expectations still yield 0/1/2 counts. */
const draw = (r: () => number, expected: number) => Math.floor(expected) + (r() < expected - Math.floor(expected) ? 1 : 0);

export type VendorSummary = {
  line_ref: string; product_code: string; period_start: string; period_end: string;
  inspected: number; defects: { code: string; count: number }[];
};

export function isSpike(lineIndex: number, periodStart: Date): boolean {
  return lineIndex === 2 && hash("spike|" + periodStart.toISOString()) % 30 === 0;
}

export function generateSummary(seed: { connectionId: string; lineIndex: 0 | 1 | 2; productCode: string; periodStart: Date }): VendorSummary {
  const r = rng(hash(`${seed.connectionId}|${seed.lineIndex}|${seed.productCode}|${seed.periodStart.toISOString()}`));
  const inspected = 3000 + Math.floor(r() * 1501);
  const pkgRate = 0.005 + r() * 0.015;
  let fmRate = 0.0001 + r() * 0.0009;
  if (isSpike(seed.lineIndex, seed.periodStart)) fmRate *= 10;
  const procRate = 0.0005 + r() * 0.0015;
  const defects: { code: string; count: number }[] = [];
  for (const [code, w] of PACKAGING) defects.push({ code, count: draw(r, inspected * pkgRate * w) });
  for (const [code, w] of FOREIGN) defects.push({ code, count: draw(r, inspected * fmRate * w) });
  defects.push({ code: "LINE_FALL", count: draw(r, inspected * procRate) });
  const end = new Date(seed.periodStart.getTime() + 3600_000);
  return {
    line_ref: `L${seed.lineIndex + 1}`, product_code: seed.productCode,
    period_start: seed.periodStart.toISOString(), period_end: end.toISOString(),
    inspected, defects: defects.filter((d) => d.count > 0),
  };
}

/** All hourly summaries for every line/product in [from, to). */
export function generateRange(connectionId: string, from: Date, to: Date): VendorSummary[] {
  const out: VendorSummary[] = [];
  const start = Math.floor(from.getTime() / 3600_000) * 3600_000;
  for (let t = start; t < to.getTime(); t += 3600_000) {
    for (const li of [0, 1, 2] as const) {
      for (const p of LINE_PRODUCTS[li]) out.push(generateSummary({ connectionId, lineIndex: li, productCode: p, periodStart: new Date(t) }));
    }
  }
  return out;
}
