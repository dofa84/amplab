import Link from "next/link";
import { asOperator } from "@/lib/session";
import { listPartnerVendors, STAGES, STAGE_LABEL } from "@/lib/partners";
import { Card, PageHeader } from "@/components/ui";

export default async function PartnersPage() {
  const vendors = await asOperator((c) => listPartnerVendors(c));
  return (
    <>
      <PageHeader title="협력사 API 관리" sub="'협력 중' 상태 업체만 표시됩니다. 업체를 눌러 API·연결·자격증명을 관리합니다." />
      <div className="grid grid-cols-2 gap-4">
        {vendors.map((v) => (
          <Link key={v.id} href={`/partners/${v.id}`}>
            <Card className="hover:border-stone-400">
              <p className="font-semibold">{v.name}</p>
              <p className="text-sm text-stone-500 mb-3">{v.main_products}</p>
              <div className="flex gap-4 text-sm">
                {STAGES.map((s) => <span key={s}>{STAGE_LABEL[s]} <b>{v.apis.filter((a) => a.stage === s).length}</b></span>)}
              </div>
            </Card>
          </Link>
        ))}
        {vendors.length === 0 && <p className="text-stone-400 text-sm">{"'협력 중' 상태 업체가 없습니다. 벤더사 관리에서 상태를 바꾸세요."}</p>}
      </div>
    </>
  );
}
