import type { PoolClient } from "pg";
import { normalizeDomain, normalizeName } from "./normalize";
import {
  createVendor, addContact, operatorTenantId, CATEGORY_LABEL, INDUSTRY_LABEL, METHOD_LABEL, ACCESS_LABEL, type VendorInput,
} from "./vendors";

/** Column headers of the download template; * = required. Lists are comma-separated Korean labels. */
export const TEMPLATE_HEADERS = [
  "업체명*", "웹사이트", "카테고리", "산업", "주요 제품", "고객사", "연동 방식", "접근 조건",
  "담당자명", "담당자 직함", "담당자 이메일", "담당자 전화",
] as const;

export const TEMPLATE_EXAMPLE: Record<string, string> = {
  "업체명*": "예시비전(주)", "웹사이트": "https://example-vision.co.kr", "카테고리": "비전검사, 품질·검사", "산업": "식품",
  "주요 제품": "X-ray 이물 검출기, 실링 검사기", "고객사": "OO식품", "연동 방식": "REST API, 파일", "접근 조건": "파트너 계약",
  "담당자명": "홍길동", "담당자 직함": "영업팀장", "담당자 이메일": "sales@example-vision.co.kr", "담당자 전화": "02-000-0000",
};

export const MAX_ROWS = 500;

export type ParsedRow = {
  row: number; // spreadsheet row number (header = 1)
  input?: VendorInput;
  contact?: { name?: string; title?: string; email?: string; phone?: string };
  error?: string;
};

const cell = (r: Record<string, unknown>, ...keys: string[]) => {
  for (const k of keys) { const v = r[k]; if (v !== undefined && v !== null && String(v).trim()) return String(v).trim(); }
  return "";
};

/** Maps "비전검사, 품질·검사" (labels or keys) to keys; unknown values are reported. */
function mapList(raw: string, labels: Record<string, string>, field: string): string[] {
  if (!raw) return [];
  const byLabel = Object.fromEntries(Object.entries(labels).map(([k, l]) => [l.toLowerCase(), k]));
  return raw.split(/[,\n/]+/).map((s) => s.trim()).filter(Boolean).map((s) => {
    const k = s.toLowerCase();
    if (k in labels) return k;
    if (byLabel[k]) return byLabel[k];
    throw new Error(`${field} '${s}'을(를) 알 수 없습니다 (가능: ${Object.values(labels).join(", ")})`);
  });
}

export function parseVendorRows(rows: Record<string, unknown>[]): ParsedRow[] {
  const out: ParsedRow[] = [];
  rows.forEach((r, i) => {
    const row = i + 2;
    if (Object.values(r).every((v) => v === undefined || v === null || !String(v).trim())) return;
    const name = cell(r, "업체명*", "업체명");
    if (!name) { out.push({ row, error: "업체명이 비어 있습니다" }); return; }
    try {
      const accessRaw = cell(r, "접근 조건");
      const access = accessRaw ? mapList(accessRaw, ACCESS_LABEL, "접근 조건")[0] : "unknown";
      const input: VendorInput = {
        name, website: cell(r, "웹사이트") || null,
        categories: mapList(cell(r, "카테고리"), CATEGORY_LABEL, "카테고리"),
        industries: mapList(cell(r, "산업"), INDUSTRY_LABEL, "산업"),
        main_products: cell(r, "주요 제품") || null, known_customers: cell(r, "고객사") || null,
        integration_methods: mapList(cell(r, "연동 방식"), METHOD_LABEL, "연동 방식"),
        access_condition: access,
      };
      const contact = { name: cell(r, "담당자명"), title: cell(r, "담당자 직함"), email: cell(r, "담당자 이메일"), phone: cell(r, "담당자 전화") };
      out.push({ row, input, ...(Object.values(contact).some(Boolean) ? { contact } : {}) });
    } catch (e) {
      out.push({ row, error: (e as Error).message });
    }
  });
  return out;
}

export type ImportResult = {
  created: number; skipped: number; failed: number;
  results: { row: number; name: string; status: "created" | "duplicate" | "error"; message?: string; id?: string }[];
};

/** Creates new vendors (status 검토). Duplicates — same domain or same normalized name, in the DB or earlier in the file — are skipped. */
export async function importVendors(c: PoolClient, actor: string, rows: ParsedRow[]): Promise<ImportResult> {
  if (rows.length > MAX_ROWS) throw new Error(`한 번에 ${MAX_ROWS}행까지 등록할 수 있습니다`);
  const t = await operatorTenantId(c);
  const existing = (await c.query("select name, domain_norm from vendors where tenant_id=$1", [t])).rows;
  const domains = new Set<string>(existing.map((x) => x.domain_norm).filter(Boolean));
  // Normalize the stored names here rather than trusting name_norm, which older rows may hold in another form.
  const names = new Set<string>(existing.map((x) => normalizeName(x.name)));
  const res: ImportResult = { created: 0, skipped: 0, failed: 0, results: [] };
  for (const r of rows) {
    const name = r.input?.name ?? "";
    if (!r.input) { res.failed++; res.results.push({ row: r.row, name, status: "error", message: r.error }); continue; }
    const d = normalizeDomain(r.input.website), n = normalizeName(r.input.name);
    if ((d && domains.has(d)) || names.has(n)) {
      res.skipped++; res.results.push({ row: r.row, name, status: "duplicate", message: d && domains.has(d) ? "같은 도메인 업체 있음" : "같은 이름 업체 있음" });
      continue;
    }
    await c.query("savepoint row_import");
    try {
      const id = await createVendor(c, actor, r.input);
      if (r.contact) await addContact(c, id, r.contact);
      await c.query("release savepoint row_import");
      if (d) domains.add(d);
      names.add(n);
      res.created++; res.results.push({ row: r.row, name, status: "created", id });
    } catch (e) {
      await c.query("rollback to savepoint row_import");
      res.failed++; res.results.push({ row: r.row, name, status: "error", message: (e as Error).message });
    }
  }
  return res;
}
