import { Card, PageHeader } from "@/components/ui";
import { VendorForm } from "@/components/VendorForm";
import { createVendorAction } from "../actions";

export default function NewVendorPage() {
  return (
    <>
      <PageHeader no="02" mark="업체" title="직접 등록" sub="직접 등록한 업체는 '검토' 상태, 검증됨으로 시작합니다." />
      <Card><VendorForm action={createVendorAction} submit="등록" /></Card>
    </>
  );
}
