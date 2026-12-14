import { PageHeader } from "@/components/ui";

export default function KeywordsPage() {
  return (
    <>
      <PageHeader no="04" mark="검색" title="키워드" sub="주 2회 업체 자동 검색에 쓰는 키워드 관리" />
      <div className="bg-surface rounded-md p-10 text-center">
        <p className="flex items-center justify-center gap-2 font-bold"><i className="inline-block size-3 bg-caution" />다음 단계에서 구현 예정</p>
        <p className="text-sm text-sub mt-2">키워드별 검색 실행 기록과 신규 발견 업체가 이 화면에 표시됩니다.</p>
      </div>
    </>
  );
}
