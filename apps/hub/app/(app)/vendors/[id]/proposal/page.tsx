import { notFound } from "next/navigation";
import { PROPOSAL_ATTACHMENT } from "@/lib/proposalAttachment";
import { asOperator, requireOperator } from "@/lib/session";
import { getVendor } from "@/lib/vendors";
import { customersForVendor } from "@/lib/customers";
import { vendorProposal } from "@/lib/proposals";
import { PageHeader } from "@/components/ui";
import { ProposalComposer } from "@/components/ProposalComposer";

export default async function VendorProposal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const op = await requireOperator();
  const data = await asOperator(async (c) => {
    const v = await getVendor(c, id);
    return v ? { v, shared: await customersForVendor(c, id) } : null;
  });
  if (!data) notFound();
  const draft = vendorProposal(data.v, data.shared, { senderEmail: op.email });
  return (
    <>
      <PageHeader no="02" mark="제휴 제안" title={`메일 · ${data.v.name}`} sub={`공동 고객사 ${data.shared.length}곳을 근거로 한 API 연동 제휴 초안입니다. 고객사 이름은 외부 업체에 노출하지 않고 수만 씁니다.`} />
      <ProposalComposer kind="vendor" id={id} draft={draft} from={op.email} backHref={`/vendors/${id}`} backLabel="벤더사" attachment={{ name: PROPOSAL_ATTACHMENT.name, size: PROPOSAL_ATTACHMENT.size, href: PROPOSAL_ATTACHMENT.href }} />
    </>
  );
}
