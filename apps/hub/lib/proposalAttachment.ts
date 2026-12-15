import { PROPOSAL_PDF_BASE64 } from "./proposalPdfData";

/** Demo proposal attached to every proposal e-mail. Served only to signed-in operators via /api/proposal-attachment. */
export function proposalPdfBytes(): Uint8Array {
  const s = atob(PROPOSAL_PDF_BASE64);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

export const PROPOSAL_ATTACHMENT = {
  name: "제안서.pdf",
  size: Math.floor((PROPOSAL_PDF_BASE64.length * 3) / 4) - (PROPOSAL_PDF_BASE64.endsWith("==") ? 2 : PROPOSAL_PDF_BASE64.endsWith("=") ? 1 : 0),
  href: "/api/proposal-attachment",
} as const;
