"use server";
import { revalidatePath } from "next/cache";
import { asOperator, requireOperator } from "@/lib/session";
import { addContactLog } from "@/lib/vendors";
import { addCustomerLog } from "@/lib/customers";
import { proposalLogText } from "@/lib/proposals";
import { PROPOSAL_ATTACHMENT } from "@/lib/proposalAttachment";

/** Demo "send": nothing is mailed; the proposal is saved to the contact history, marked as not sent. */
export async function recordProposalAction(kind: "vendor" | "customer", id: string, x: { to: string[]; subject: string; body: string; attach?: boolean }) {
  const op = await requireOperator();
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("bad id");
  const subject = String(x.subject ?? "").slice(0, 300), body = String(x.body ?? "").slice(0, 20000);
  if (!subject.trim() || !body.trim()) return { error: "제목과 본문을 입력하세요" };
  const log = proposalLogText((x.to ?? []).map(String), subject, body, x.attach === false ? [] : [PROPOSAL_ATTACHMENT.name]);
  await asOperator((c) => kind === "vendor"
    ? addContactLog(c, op.email, id, { method: "email", body: log, next_action: "제안 회신 확인" })
    : addCustomerLog(c, op.email, id, { method: "email", body: log, next_action: "제안 회신 확인" }));
  revalidatePath(kind === "vendor" ? `/vendors/${id}` : `/customers/${id}`);
  return { ok: true as const };
}
