import { PageHeader } from "@/components/ui";
import { VendorImport } from "@/components/VendorImport";

export default function VendorImportPage() {
  return (
    <>
      <PageHeader no="01" mark="엑셀" title="대량 등록" sub="전시회 참가사 목록, 협회 회원사 명단 등을 한 번에 등록합니다. 모두 '검토' 상태로 들어갑니다." />
      <VendorImport />
    </>
  );
}
