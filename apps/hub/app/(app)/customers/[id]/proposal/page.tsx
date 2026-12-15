import { notFound } from "next/navigation";
import { PROPOSAL_ATTACHMENT } from "@/lib/proposalAttachment";
import { asOperator, requireOperator } from "@/lib/session";
import { getCustomer, STAGE_LABEL } from "@/lib/customers";
import { customerProposal } from "@/lib/proposals";
import { PageHeader } from "@/components/ui";
import { ProposalComposer } from "@/components/ProposalComposer";

export default async function CustomerProposal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const op = await requireOperator();
  const cu = await asOperator((c) => getCustomer(c, id));
  if (!cu) notFound();
  const draft = customerProposal(cu, { senderEmail: op.email });
  return (
    <>
      <PageHeader no="01" mark="제안" title={`메일 · ${cu.name}`} sub={`현재 단계 ${STAGE_LABEL[cu.stage]} 기준으로 작성한 초안입니다. 주요 품목·사용 중인 벤더·담당자 정보를 반영했습니다.`} />
      <ProposalComposer kind="customer" id={id} draft={draft} from={op.email} backHref={`/customers/${id}`} backLabel="고객사" attachment={{ name: PROPOSAL_ATTACHMENT.name, size: PROPOSAL_ATTACHMENT.size, href: PROPOSAL_ATTACHMENT.href }} />
    </>
  );
}
