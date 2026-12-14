import Link from "next/link";
import { asOperator } from "@/lib/session";
import { listPartnerVendors, STAGES, STAGE_LABEL } from "@/lib/partners";
import { PageHeader } from "@/components/ui";

export default async function PartnersPage() {
  const vendors = await asOperator((c) => listPartnerVendors(c));
  return (
    <>
      <PageHeader no="02" mark="협력사" title="API 관리" sub="'협력 중' 상태 업체만 표시됩니다. 업체를 열어 API 개발 단계·고객 공장 연결·자격증명을 관리합니다." />
      <div className="grid grid-cols-2 gap-5">
        {vendors.map((v) => (
          <Link key={v.id} href={`/partners/${v.id}`} className="group bg-surface rounded-md p-6 hover:outline-2 hover:outline-ink transition">
            <div className="flex items-start justify-between">
              <p className="text-xl font-bold">{v.name}</p>
              <span className="flex items-center gap-1.5 text-sm text-sub group-hover:text-ink"><i className="inline-block size-3 bg-rule group-hover:bg-pg" />열기</span>
            </div>
            <p className="text-sm text-sub mt-1 mb-6">{v.main_products}</p>
            <div className="grid grid-cols-3 border-t border-rule pt-3">
              {STAGES.map((s) => (
                <div key={s}>
                  <p className="text-xs text-mute">{STAGE_LABEL[s]}</p>
                  <p className={`text-2xl font-bold ${s === "done" ? "text-pg-deep" : ""}`}>{v.apis.filter((a) => a.stage === s).length}</p>
                </div>
              ))}
            </div>
          </Link>
        ))}
        {vendors.length === 0 && <p className="text-mute text-sm">{"'협력 중' 상태 업체가 없습니다. 벤더사 관리에서 상태를 바꾸세요."}</p>}
      </div>
    </>
  );
}
