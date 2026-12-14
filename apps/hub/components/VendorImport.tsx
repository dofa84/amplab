"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { parseVendorRows, TEMPLATE_HEADERS, TEMPLATE_EXAMPLE, MAX_ROWS, type ParsedRow, type ImportResult } from "@/lib/vendorImport";
import { CATEGORY_LABEL, INDUSTRY_LABEL, METHOD_LABEL, ACCESS_LABEL } from "@/lib/vendors";
import { importVendorsAction } from "@/app/(app)/vendors/actions";
import { Badge, btnCls, ghostBtnCls, tableCls, thCls, tdCls, trCls } from "./ui";

function downloadTemplate() {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet([TEMPLATE_EXAMPLE], { header: [...TEMPLATE_HEADERS] });
  ws["!cols"] = TEMPLATE_HEADERS.map((h) => ({ wch: Math.max(12, h.length * 2 + 4) }));
  XLSX.utils.book_append_sheet(wb, ws, "벤더 목록");
  const guide = [
    ["항목", "입력 방법"],
    ["업체명*", "필수. 2행의 예시는 지우고 작성하세요."],
    ["카테고리", Object.values(CATEGORY_LABEL).join(", ") + " (쉼표로 여러 개)"],
    ["산업", Object.values(INDUSTRY_LABEL).join(", ")],
    ["연동 방식", Object.values(METHOD_LABEL).join(", ")],
    ["접근 조건", Object.values(ACCESS_LABEL).join(", ") + " (하나)"],
    ["중복", "같은 도메인 또는 같은 업체명(㈜·공백 무시)이 이미 있으면 건너뜁니다."],
    ["상태", "모두 '검토' 상태로 등록됩니다."],
  ];
  const g = XLSX.utils.aoa_to_sheet(guide);
  g["!cols"] = [{ wch: 14 }, { wch: 90 }];
  XLSX.utils.book_append_sheet(wb, g, "작성 안내");
  const blob = new Blob([XLSX.write(wb, { type: "array", bookType: "xlsx" })],
    { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "벤더_대량등록_양식.xlsx" });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function VendorImport() {
  const [file, setFile] = useState<string>("");
  const [raw, setRaw] = useState<Record<string, unknown>[]>([]);
  const [parsed, setParsed] = useState<ParsedRow[]>([]);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string>("");
  const [pending, start] = useTransition();

  async function onFile(f: File | undefined) {
    setResult(null); setError(""); setParsed([]); setRaw([]);
    if (!f) return;
    setFile(f.name);
    try {
      const wb = XLSX.read(await f.arrayBuffer());
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "", raw: false });
      if (rows.length > MAX_ROWS) { setError(`${rows.length}행입니다. 한 번에 ${MAX_ROWS}행까지 등록할 수 있습니다.`); return; }
      if (rows.length && !("업체명*" in rows[0] || "업체명" in rows[0])) { setError("첫 행에 '업체명*' 열이 없습니다. 양식을 내려받아 사용하세요."); return; }
      setRaw(rows); setParsed(parseVendorRows(rows));
    } catch {
      setError("파일을 읽을 수 없습니다. .xlsx, .xls, .csv 파일인지 확인하세요.");
    }
  }

  const ok = parsed.filter((p) => p.input).length, bad = parsed.length - ok;

  return (
    <div className="space-y-6">
      <section className="bg-surface rounded-md p-6 grid grid-cols-3 gap-6">
        {[
          { n: "01", t: "양식 내려받기", d: "열 이름을 바꾸지 마세요. 허용 값은 '작성 안내' 시트에 있습니다.",
            el: <button type="button" onClick={downloadTemplate} className={ghostBtnCls}>양식 내려받기 (.xlsx) ↓</button> },
          { n: "02", t: "파일 올리기", d: `최대 ${MAX_ROWS}행. 첫 번째 시트만 읽습니다.`,
            el: (
              <label className={`${btnCls} cursor-pointer`}>파일 선택
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
              </label>) },
          { n: "03", t: "확인 후 등록", d: "오류 행은 빼고 등록합니다. 중복 업체는 건너뜁니다.",
            el: <button type="button" disabled={!ok || pending || !!result} className={`${btnCls} disabled:opacity-40`}
              onClick={() => start(async () => {
                const r = await importVendorsAction(raw);
                if ("error" in r) setError(r.error); else setResult(r);
              })}>{pending ? "등록 중…" : `${ok}개 업체 등록`}</button> },
        ].map((s) => (
          <div key={s.n} className="border-t-2 border-ink pt-3">
            <p className="text-sm font-bold"><span className="text-xs mr-2">{s.n}</span>{s.t}</p>
            <p className="text-xs text-sub mt-1 mb-3 min-h-8">{s.d}</p>
            {s.el}
          </div>
        ))}
      </section>

      {error && <p className="border-l-4 border-bad bg-surface px-4 py-3 text-sm">{error}</p>}

      {result && (
        <section className="border-l-4 border-pg bg-surface px-5 py-4">
          <p className="font-bold">등록 완료 · 신규 <span className="mark">{result.created}</span> · 중복 건너뜀 {result.skipped} · 오류 {result.failed}</p>
          <Link href="/vendors?status=review" className="text-sm text-sub underline underline-offset-2 hover:text-ink">벤더사 관리에서 &apos;검토&apos; 목록 보기 →</Link>
        </section>
      )}

      {parsed.length > 0 && (
        <section>
          <p className="text-sm mb-2"><b>{file}</b> · {parsed.length}행 · <span className="text-pg-deep font-bold">등록 가능 {ok}</span>{bad > 0 && <span className="text-bad font-bold"> · 오류 {bad}</span>}</p>
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className={tableCls}>
              <thead className="sticky top-0 bg-paper"><tr>{["행", "업체명", "웹사이트", "카테고리", "연동 방식", "담당자", "결과"].map((h) => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
              <tbody>
                {parsed.map((p) => {
                  const r = result?.results.find((x) => x.row === p.row);
                  return (
                    <tr key={p.row} className={trCls}>
                      <td className={`${tdCls} text-mute tabular-nums`}>{p.row}</td>
                      <td className={`${tdCls} font-bold`}>{p.input?.name ?? "-"}</td>
                      <td className={`${tdCls} text-sub`}>{p.input?.website ?? "-"}</td>
                      <td className={tdCls}>{p.input?.categories?.map((c) => CATEGORY_LABEL[c]).join(", ") || "-"}</td>
                      <td className={tdCls}>{p.input?.integration_methods?.map((m) => METHOD_LABEL[m]).join(", ") || "-"}</td>
                      <td className={`${tdCls} text-sub`}>{p.contact ? [p.contact.name, p.contact.email].filter(Boolean).join(" · ") : "-"}</td>
                      <td className={tdCls}>
                        {r ? (r.status === "created" ? <Badge tone="green">등록됨</Badge>
                          : r.status === "duplicate" ? <span className="text-xs text-sub"><Badge tone="amber">중복</Badge> {r.message}</span>
                          : <span className="text-xs text-bad"><Badge tone="red">오류</Badge> {r.message}</span>)
                          : p.error ? <span className="text-xs text-bad"><Badge tone="red">오류</Badge> {p.error}</span>
                          : <Badge>대기</Badge>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
