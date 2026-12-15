import { Card, PageHeader } from "@/components/ui";
import { NewCustomerForm } from "@/components/CustomerForms";

export default function NewCustomerPage() {
  return (
    <>
      <PageHeader no="01" mark="고객사" title="등록" sub="새 고객사는 MQL 단계로 시작합니다. 주요 담당자는 2명까지 등록합니다." />
      <Card><NewCustomerForm /></Card>
    </>
  );
}
