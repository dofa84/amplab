import { requireOperator } from "@/lib/session";
import { PROPOSAL_ATTACHMENT, proposalPdfBytes } from "@/lib/proposalAttachment";

// Operators only: requireOperator redirects anyone else to /login.
export async function GET() {
  await requireOperator();
  return new Response(proposalPdfBytes() as BodyInit, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="proposal.pdf"; filename*=UTF-8''${encodeURIComponent(PROPOSAL_ATTACHMENT.name)}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
