/**
 * Proposal e-mail drafts. Written from the record's own data by templates — no LLM is connected,
 * so the screen says so. Pure functions: safe to unit-test and to render on the server.
 */
import type { Stage } from "./customers";
import { CATEGORY_LABEL, METHOD_LABEL } from "./vendors";

export type Recipient = { name: string; email: string };
export type Draft = { to: Recipient[]; missing: string[]; subject: string; body: string };
type Person = { name?: string | null; title?: string | null; email?: string | null };

/** "식품안전팀 과장" → "과장님"; no title → "님". */
function honorific(p?: Person) {
  if (!p?.name) return "담당자님";
  const last = p.title?.trim().split(/\s+/).pop();
  return `${p.name} ${last ? `${last}님` : "님"}`.replace(" 님", "님");
}

function recipients(people: Person[]) {
  const to = people.filter((p) => p.email).map((p) => ({ name: p.name || p.email!, email: p.email! }));
  const missing = people.filter((p) => !p.email).map((p) => p.name || "(이름 없음)");
  return { to, missing };
}

const signature = (sender: string) => `\n\n감사합니다.\n\n판틀(PANTL110) 영업팀\n${sender}`;

type CustomerLike = {
  name: string; stage: Stage; main_items: string | null;
  contacts: Person[];
  vendors: { vendor_name: string; match: { name: string } | null }[];
};

export function customerProposal(cu: CustomerLike, o: { senderEmail: string }): Draft {
  const { to, missing } = recipients(cu.contacts);
  const greet = to.length ? honorific(cu.contacts.find((p) => p.email)) : honorific(cu.contacts[0]);
  const items = cu.main_items ? `${cu.main_items} 생산 라인` : "생산 라인";
  const used = cu.vendors.map((v) => v.match?.name ?? v.vendor_name);
  const usedLine = used.length
    ? `현재 쓰고 계신 ${used.join(", ")} 장비의 검사 데이터를 판틀 MES 화면에서 그대로 보실 수 있도록 연동해 드릴 수 있습니다.`
    : "사용 중이신 비전검사·이물 검출 장비가 있다면, 그 데이터를 판틀 MES 화면으로 바로 가져올 수 있습니다.";

  let subject: string, core: string;
  if (cu.stage === "mql" || cu.stage === "sal") {
    subject = `[판틀] ${cu.name} ${items} 검사 데이터 관리 방안 소개`;
    core = `판틀 소개 자료를 보내 드립니다. 판틀은 중소 식품 공장을 위한 가벼운 MES입니다.

${cu.name}의 ${items}에서 나오는 포장 불량·이물 검출 기록을 사람이 옮겨 적지 않고, 장비에서 바로 받아 하루·주 단위로 정리해 드립니다.

${usedLine}

30분 정도 온라인으로 화면을 보여 드려도 될까요? 편하신 시간을 알려 주시면 맞추겠습니다.`;
  } else if (cu.stage === "sql") {
    subject = `[판틀] ${cu.name} 검사 데이터 연동 PoC 제안`;
    core = `지난번 말씀 주신 내용을 바탕으로 ${items}에 대한 2주 PoC를 제안드립니다.

1. 범위: ${items}의 비전검사·이물 검출 데이터 자동 수집
2. 결과물: 라인별 포장 불량률·이물 비율 주간 리포트, 급증 시간대 알림
3. 연동: ${used.length ? used.join(", ") : "사용 중이신 장비"} → 판틀 벤더 API 허브 → 판틀 MES
4. 준비 사항: 장비 업체 API 접근 권한(또는 담당자 연결), 라인·제품 목록

${usedLine}

괜찮으시면 이번 주 중 30분 정도 범위와 일정을 함께 정하고 싶습니다.`;
  } else if (cu.stage === "won") {
    subject = `[판틀] ${cu.name} 연동 범위 확대 제안`;
    core = `판틀을 사용해 주셔서 감사합니다. 현재 연동된 라인의 운영 결과를 바탕으로 다른 라인과 장비까지 연동 범위를 넓히는 방안을 제안드립니다.

${usedLine}

다음 정기 점검 때 확대 대상 라인을 함께 정하면 좋겠습니다.`;
  } else {
    subject = `[판틀] ${cu.name} 안부 및 신규 기능 안내`;
    core = `오랜만에 연락드립니다. 그사이 판틀에 장비 데이터 자동 연동 기능이 추가되어 안내드립니다.

${usedLine}

다시 검토하실 의향이 있으시면 편하게 회신 부탁드립니다.`;
  }
  return { to, missing, subject, body: `${greet}, 안녕하세요.\n판틀 영업팀입니다.\n\n${core}${signature(o.senderEmail)}` };
}

type VendorLike = {
  name: string; main_products: string | null; categories: string[]; integration_methods: string[];
  contacts: Person[];
};

/** Partnership proposal to a vendor. Shared customers are given as a count only — never named to a third party. */
export function vendorProposal(v: VendorLike, shared: { kind: "exact" | "partial" }[], o: { senderEmail: string }): Draft {
  const { to, missing } = recipients(v.contacts);
  const greet = to.length ? honorific(v.contacts.find((p) => p.email)) : honorific(v.contacts[0]);
  const product = v.main_products ?? (v.categories.map((c) => CATEGORY_LABEL[c] ?? c).join(", ") || "귀사 장비");
  const methods = v.integration_methods.filter((m) => m !== "unknown" && m !== "none").map((m) => METHOD_LABEL[m]);
  const sharedLine = shared.length
    ? `판틀을 쓰고 있거나 도입을 검토 중인 식품 공장 가운데 ${shared.length}곳이 이미 귀사의 ${product}을(를) 사용하고 있습니다. 이 공장들은 장비 검사 데이터를 MES에서 함께 보기를 원하고 있습니다.`
    : `판틀 고객사인 중소 식품 공장들은 ${product} 같은 검사 장비의 데이터를 MES에서 함께 보기를 원하고 있습니다.`;
  const subject = `[판틀] ${v.name} 검사 데이터 API 연동 제휴 제안`;
  const body = `${greet}, 안녕하세요.
식품 공장용 MES 판틀(PANTL110) 영업팀입니다.

${sharedLine}

그래서 ${v.name}과(와) 검사 결과 데이터 API 연동 제휴를 제안드립니다.

1. 연동 데이터: 라인·제품별 검사 수량, 불량 유형·건수 (요약 데이터, 이미지 원본 불필요)
2. 연동 방식: ${methods.length ? `${methods.join(", ")} (현재 제공 중이신 방식 기준)` : "귀사가 제공하시는 방식에 맞추겠습니다 (REST API, 파일 등)"}
3. 보안: 고객 공장별 키 분리, 저장 시 암호화, 고객이 동의한 데이터만 조회
4. 기대 효과: 공동 고객의 장비 활용도가 올라가고, 판틀 고객 공장으로의 신규 판매 기회

API 문서나 샌드박스 계정을 받을 수 있을지, 30분 정도 통화 가능하신 시간을 알려 주시면 감사하겠습니다.${signature(o.senderEmail)}`;
  return { to, missing, subject, body };
}

export function mailtoHref(to: Recipient[], subject: string, body: string) {
  return `mailto:${to.map((r) => r.email).join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Text saved to contact history on a demo "send" (nothing is mailed). */
export function proposalLogText(to: string[], subject: string, body: string, attachments: string[]) {
  return `[제안 메일 · 데모, 실제 미발송]\n받는 사람: ${to.join(", ") || "-"}\n첨부: ${attachments.join(", ") || "없음"}\n제목: ${subject}\n\n${body}`;
}
