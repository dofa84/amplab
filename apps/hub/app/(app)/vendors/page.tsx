import Link from "next/link";
import { asOperator } from "@/lib/session";
import { listVendors, STATUSES, STATUS_LABEL, METHOD_LABEL, ACCESS_LABEL, CATEGORY_LABEL } from "@/lib/vendors";
import { Badge, ButtonLink, PageHeader, STATUS_TONE } from "@/components/ui";

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; category?: string }> }) {
  const sp = await searchParams;
  const all = await asOperator((c) => listVendors(c, { q: sp.q, category: sp.category }));
  const rows = sp.status ? all.filter((v) => v.status === sp.status) : all;
  const count = (s: string) => all.filter((v) => v.status === s).length;
  const href = (s?: string) => `/vendors?${new URLSearchParams({ ...(s ? { status: s } : {}), ...(sp.q ? { q: sp.q } : {}), ...(sp.category ? { category: sp.category } : {}) })}`;
  return (
    <>
      <PageHeader title="벤더사 관리" sub="연동 후보 벤더 발굴·컨택·계약 진행 관리" action={<ButtonLink href="/vendors/new">+ 업체 직접 등록</ButtonLink>} />
      <div className="flex flex-wrap gap-1 mb-3 text-sm">
        <Link href={href()} className={`px-3 py-1 rounded ${!sp.status ? "bg-stone-900 text-white" : "bg-white border"}`}>전체 {all.length}</Link>
        {STATUSES.map((s) => (
          <Link key={s} href={href(s)} className={`px-3 py-1 rounded ${sp.status === s ? "bg-stone-900 text-white" : "bg-white border"}`}>
            {STATUS_LABEL[s]} {count(s)}
          </Link>
        ))}
      </div>
      <form className="flex gap-2 mb-4 text-sm">
        {sp.status && <input type="hidden" name="status" value={sp.status} />}
        <input name="q" defaultValue={sp.q} placeholder="업체명·제품·고객사 검색" className="border rounded px-2 py-1.5 w-72 bg-white" />
        <select name="category" defaultValue={sp.category ?? ""} className="border rounded px-2 py-1.5 bg-white">
          <option value="">전체 카테고리</option>
          {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="border rounded px-3 bg-white">검색</button>
      </form>
      <div className="bg-white border border-stone-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-stone-500 border-b">
            <tr>{["업체명", "주요 제품", "고객사", "연동 방식", "접근 조건", "상태", "출처"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id} className="border-b last:border-0 hover:bg-stone-50 align-top">
                <td className="px-3 py-2 font-medium"><Link href={`/vendors/${v.id}`} className="hover:underline">{v.name}</Link>
                  <div className="text-xs text-stone-400">{v.categories.map((c) => CATEGORY_LABEL[c] ?? c).join(", ")}</div></td>
                <td className="px-3 py-2 max-w-64 text-stone-600">{v.main_products ?? "-"}</td>
                <td className="px-3 py-2 max-w-48 text-stone-600">{v.known_customers ?? "-"}</td>
                <td className="px-3 py-2"><div className="flex flex-wrap gap-1">{v.integration_methods.map((m) => <Badge key={m}>{METHOD_LABEL[m]}</Badge>)}</div></td>
                <td className="px-3 py-2 whitespace-nowrap">{ACCESS_LABEL[v.access_condition]}</td>
                <td className="px-3 py-2"><Badge tone={STATUS_TONE[v.status]}>{STATUS_LABEL[v.status]}</Badge></td>
                <td className="px-3 py-2">{v.source === "auto_search"
                  ? <Badge tone={v.verified ? "blue" : "amber"}>자동검색{v.verified ? "" : "·미검증"}</Badge>
                  : <Badge>직접 입력</Badge>}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-stone-400">해당하는 업체가 없습니다.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
