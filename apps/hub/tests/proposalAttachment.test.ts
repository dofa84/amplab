import { test, expect } from "vitest";
import { PROPOSAL_ATTACHMENT, proposalPdfBytes } from "@/lib/proposalAttachment";
import { proposalLogText } from "@/lib/proposals";

test("attachment is named 제안서.pdf and is a real PDF", () => {
  expect(PROPOSAL_ATTACHMENT.name).toBe("제안서.pdf");
  const b = proposalPdfBytes();
  expect(new TextDecoder().decode(b.slice(0, 5))).toBe("%PDF-");
  expect(b.length).toBe(PROPOSAL_ATTACHMENT.size);
});

test("demo-send log records the attachment and the not-sent marker", () => {
  const t = proposalLogText(["a@x.invalid"], "제목", "본문", [PROPOSAL_ATTACHMENT.name]);
  expect(t).toContain("[제안 메일 · 데모, 실제 미발송]");
  expect(t).toContain("첨부: 제안서.pdf");
  expect(t).toContain("받는 사람: a@x.invalid");
});

test("log without attachments says none", () => {
  expect(proposalLogText([], "s", "b", [])).toContain("첨부: 없음");
});
