# 벤더 API 허브 데모 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 목요일(2026-12-17) 대표 시연용 데모: 벤더 CRM + 협력사 API/연결 관리 + 판틀 AI용 조회 API + 별도 MES AI 어시스턴트(LLM 없는 와이어프레임).

**Architecture:** npm workspaces 모노레포. `apps/hub`(Next.js App Router)가 UI·REST·가짜 벤더 API·주기 호출을 모두 담당. DB는 Supabase Postgres, 모든 서버 쿼리는 `pg`로 트랜잭션 안에서 `request.jwt.claims`를 설정해 RLS가 운영자/API키 양쪽을 동일하게 격리. 로그인만 Supabase Auth. `apps/mes-assistant`는 허브 REST v1을 API 키로만 호출.

**Tech Stack:** Node 22, TypeScript, Next.js 15, `@opennextjs/cloudflare`, `pg`, `@supabase/ssr`, Tailwind, Vitest, PostgreSQL 16(로컬 테스트), Supabase(무료 플랜), Cloudflare Workers.

**Spec:** `docs/superpowers/specs/2026-12-14-vendor-api-hub-design.md`

## Global Constraints

- UI 언어 한국어.
- 시뮬레이션 데이터는 화면·API 응답 모두 `simulated: true` 표시.
- 벤더 비밀 키는 평문으로 화면·로그·응답에 나가지 않음. 화면은 끝 4자리 마스킹만.
- 판틀용 API 키는 SHA-256 해시만 저장, 발급 시 1회 평문 표시. 범위는 `read:master`, `read:inspection`.
- 모든 비율의 분모는 `total_inspected`. 제품 1개 = 대표 불량 1개. 시간은 KST(Asia/Seoul), 주 시작 월요일.
- 실존 업체를 `협력 중`으로 시드하지 않음.
- MES AI 어시스턴트: "판틀 공식 제품 아님, 입사 과제 컨셉 데모" 표시, 판틀 로고·디자인 미사용, 자유 입력 비활성.
- **스펙 대비 변경(계획 측 결정)**: 벤더 자격증명은 Supabase Vault 대신 앱 측 AES-256-GCM 암호화(`CREDENTIALS_ENC_KEY`)로 `connection_credentials`에 저장. 이유: 로컬 Postgres로 테스트 가능, 이틀 일정. 판매 단계에서 Vault/KMS로 교체.

## Review Focus

1. 다른 테넌트의 API 키로 조회 → 빈 결과(403 아님, 데이터 0건). Task 2, Task 7 테스트.
2. 기간에 데이터가 하나도 없는 조회 → 비율 `null`, 500 아님. Task 7 테스트.
3. 매핑 안 된 벤더 불량 코드 → 표준 코드 `other`로 저장되고 원본 코드는 `vendor_raw_code`에 보존, 수집은 실패하지 않음. Task 6 테스트.
4. 같은 구간 재호출(재시도·백필 중복) → 요약 중복 생성 없이 덮어쓰기. Task 6 테스트.
5. 폐기(revoked)된 API 키 → 401. Task 7 테스트.

---

## File Structure

```
package.json                     workspaces, 공통 스크립트
supabase/migrations/0001_schema.sql   테이블·RLS·정책
supabase/seed.sql                정적 시드(불량 분류 등)
scripts/test-db.sh               로컬 PG 기동 + shim + 마이그레이션
scripts/supabase-shim.sql        로컬용 auth 스키마/롤 (Supabase에는 이미 있음)
apps/hub/
  lib/db.ts                      withClaims()
  lib/crypto.ts                  encryptSecret/decryptSecret/mask
  lib/apiKeys.ts                 issueApiKey/verifyApiKey
  lib/simulator.ts               generateSummary()
  lib/pull.ts                    pullConnection()
  lib/defects.ts                 mapDefectCode()
  lib/inspection.ts              querySummaries()
  lib/discovery.ts               normalizeDomain/registerDiscoveries()
  scripts/seed-demo.ts, scripts/backfill.ts
  app/api/mock-vendor/v1/summaries/route.ts
  app/api/cron/pull/route.ts
  app/api/v1/{factories,factories/[id]/lines,defect-types,inspection-summaries}/route.ts
  app/api/internal/{keywords,search-runs,search-runs/[id]/discoveries,search-runs/[id]/finish}/route.ts
  app/api/mcp/route.ts
  app/(app)/vendors/..., partners/..., self-api/..., keywords/...
  app/login/page.tsx, middleware.ts
  tests/*.test.ts
apps/mes-assistant/
  lib/questions.ts               프리셋 질문 → API 호출 → 템플릿 문장
  app/page.tsx
  tests/questions.test.ts
docs/scheduled-search-task.md    예약 작업 프롬프트·설정
```

## Task 1: 모노레포 + 로컬 테스트 DB

**Files:** Create `package.json`, `apps/hub/*`(create-next-app), `apps/mes-assistant/*`(create-next-app), `scripts/test-db.sh`, `scripts/supabase-shim.sql`, `apps/hub/vitest.config.ts`, `apps/hub/tests/setup.ts`, `.gitignore`, `.env.example`

**Interfaces — Produces:** `npm run test:db` (로컬 PG를 `$SCRATCH/pg`에 띄우고 `postgres://postgres@localhost:54329/amplab_test`에 shim+마이그레이션 적용), 테스트에서 `process.env.DATABASE_URL` 사용.

- [ ] shim: `auth` 스키마, `auth.jwt()`(= `current_setting('request.jwt.claims', true)::jsonb`), 롤 `anon`, `authenticated`, `service_role`(BYPASSRLS).
- [ ] smoke test `tests/smoke.test.ts`: `select 1` 성공. Run `npm -w apps/hub run test` → PASS.
- [ ] Commit.

## Task 2: 스키마 + RLS

**Files:** Create `supabase/migrations/0001_schema.sql`, `supabase/seed.sql`; Test `apps/hub/tests/rls.test.ts`

**Interfaces — Produces (테이블, 모두 `id uuid pk default gen_random_uuid()`, `created_at`):**
- `tenants(name, kind 'operator'|'customer')`
- `operator_users(user_id uuid unique, email, role 'sales'|'admin')`
- `factories(tenant_id, name)`, `lines(tenant_id, factory_id, name)`, `products(tenant_id, code, name)`
- `vendors(tenant_id, name, website, domain_norm, name_norm, industries text[], categories text[], main_products text, known_customers text, integration_methods text[]`(rest|punchout|edi|file|none|unknown)`, access_condition`(public|partner|customer_account|unknown)`, status`(review|contacting|promising|partner|dropped)`, source`(manual|auto_search)`, source_url, verified bool)` — unique(tenant_id, domain_norm) where domain_norm not null
- `vendor_contacts(tenant_id, vendor_id, name, title, email, phone, source_url)`
- `contact_logs(tenant_id, vendor_id, at, method, author_email, body, next_action, next_action_due)`
- `vendor_status_history(tenant_id, vendor_id, from_status, to_status, changed_by, at)`
- `vendor_apis(tenant_id, vendor_id, name, description, doc_url, auth_type, data_kind, stage`(backlog|dev|done)`)`
- `connections(tenant_id`(고객)`, factory_id, vendor_api_id, environment`(sandbox|prod)`, status`(disconnected|ok|error|paused)`, simulated bool, last_received_at, last_error)`
- `connection_credentials(connection_id pk, tenant_id, api_key_enc, secret_enc, last4_key, last4_secret, expires_at, rotated_at)`
- `connection_call_logs(tenant_id, connection_id, at, ok bool, status_code, latency_ms, error)`
- `defect_types(code pk, category, name_ko)` — 시드: `packaging.seal, packaging.print, packaging.label, packaging.ocr, packaging.dent, packaging.crack, foreign.metal, foreign.nonmetal, foreign.hair, foreign.insect, foreign.other, process.fallen, process.missing, other`(category packaging? → `other`는 category `process`가 아니라 별도: category 컬럼에 `other` 허용)
- `vendor_defect_mappings(vendor_id, raw_code, defect_code)` unique(vendor_id, raw_code)
- `inspection_summaries(tenant_id, factory_id, line_id, product_id, lot, period_start timestamptz, period_end, total_inspected int, total_defects int, connection_id, simulated bool, received_at)` unique(connection_id, line_id, product_id, period_start)
- `inspection_summary_defects(summary_id, tenant_id, defect_code, count, vendor_raw_code)`
- `api_keys(tenant_id, name, prefix, key_hash unique, scopes text[], revoked_at, last_used_at, call_count bigint default 0)`
- `search_keywords(tenant_id, keyword, active, last_run_at)`, `search_runs(tenant_id, started_at, finished_at, new_count, dup_count)`, `vendor_discoveries(tenant_id, run_id, vendor_id, keyword, source_url, found_at)`
- `audit_logs(tenant_id, actor, action, target, at)`

**RLS:** 모든 테이블 enable. 정책 2종을 헬퍼 함수로:
- `app.is_operator()` = `auth.jwt()->>'app_role' = 'operator'` → 전 행 접근
- `app.claim_tenant()` = `(auth.jwt()->>'tenant_id')::uuid`, `app_role='api_key'`이면 `tenant_id = app.claim_tenant()` 행만 select.
- `defect_types`는 모두 select 가능.

- [ ] Test `rls.test.ts`: 테넌트 A·B에 각각 factory 1개 생성(서비스 롤) 후 — `api_key` 클레임(A)으로 `select * from factories` → 1건, A의 것만; operator 클레임 → 2건; 클레임 없음(anon) → 0건; api_key 클레임으로 `insert into vendors` → 오류.
- [ ] Run → FAIL(테이블 없음). 마이그레이션 작성. Run → PASS. Commit.

## Task 3: DB 헬퍼 · 암호화 · API 키

**Files:** Create `apps/hub/lib/db.ts`, `lib/crypto.ts`, `lib/apiKeys.ts`; Test `tests/lib.test.ts`

**Interfaces — Produces:**
- `withClaims<T>(claims: {app_role:'operator'|'api_key'|'service'; tenant_id?: string; email?: string}, fn:(c: PoolClient)=>Promise<T>): Promise<T>` — `begin; set local role authenticated`(service면 `service_role`)`; select set_config('request.jwt.claims', $1, true); … commit`.
- `encryptSecret(plain:string): string` (base64 `iv.tag.ct`), `decryptSecret(enc:string): string`, `mask(plain:string): string` → `'••••' + last4`.
- `issueApiKey(tenantId, name, scopes): Promise<{id, plaintext}>` 형식 `amp_live_<32 hex>`, `verifyApiKey(plaintext): Promise<{id, tenantId, scopes}|null>` — 폐기 키는 null, 성공 시 `call_count+1`, `last_used_at=now()`.

- [ ] Tests: 암복호 왕복 일치, 다른 키로 복호화 시 throw, `mask('abcd1234')==='••••1234'`; 발급 키 verify 성공, DB의 `key_hash`가 평문과 다름, 폐기 후 verify → null.
- [ ] Implement, PASS, Commit.

## Task 4: 데모 시드

**Files:** Create `apps/hub/scripts/seed-demo.ts`; Test `tests/seed.test.ts`

**Values (스펙 8장):** 운영 테넌트 "판틀(운영)"; 고객 테넌트 "데모 식품공장"; 공장 "데모 1공장"; 라인 "1번 라인 봉지 포장", "2번 라인 컵 포장", "3번 라인 박스 포장"; 제품 5개(예: 봉지라면, 컵라면, 스낵, 즉석밥, 냉동만두). 벤더: SAIGE(status `promising`, 비전검사, 실존), "Demo Vision"(status `partner`, 시뮬레이션 전용) + vendor_api "검사 요약 API"(stage `done`) + 연결(데모 1공장, prod, simulated=true, 키·시크릿 랜덤 암호화 저장), 식품안전나라(status `review`, 공공데이터, integration rest, access public). Demo Vision 원본 코드 매핑: `SEAL_DEF→packaging.seal, PRINT_DEF→packaging.print, LABEL_MISS→packaging.label, DATE_OCR→packaging.ocr, DENT→packaging.dent, MICRO_CRACK→packaging.crack, FM_METAL→foreign.metal, FM_PLASTIC→foreign.nonmetal, FM_HAIR→foreign.hair, FM_INSECT→foreign.insect, LINE_FALL→process.fallen`. 운영자 계정은 env `SEED_ADMIN_EMAIL`로 operator_users에 등록(Supabase Auth 사용자는 대시보드에서 생성). 고객 테넌트용 판틀 API 키 1개 발급 후 평문을 콘솔에 1회 출력.

- [ ] Test: 시드 2회 실행해도 벤더·라인 수 동일(멱등), `partner` 상태 벤더는 "Demo Vision" 하나뿐.
- [ ] Implement, PASS, Commit.

## Task 5: 가짜 벤더 API + 시뮬레이터

**Files:** Create `lib/simulator.ts`, `app/api/mock-vendor/v1/summaries/route.ts`; Test `tests/simulator.test.ts`

**Interfaces — Produces:**
- `generateSummary(seed: {connectionId, lineIndex: 0|1|2, productCode, periodStart: Date}): {line_ref, product_code, period_start, period_end, inspected, defects: {code: string; count: number}[]}` — 결정적(같은 입력 → 같은 출력, 문자열 해시 시드 PRNG). 시간당 검사수 3000~4500, 포장 불량률 0.5~2%, 이물 0.01~0.1%, 공정 0.05~0.2%. 이상치: 3번 라인(lineIndex 2)에서 시드 기반으로 약 30구간 중 1구간 이물 ×10. `inspected` ≥ 불량 합.
- `GET /api/mock-vendor/v1/summaries?connection=<id>&from=<iso>&to=<iso>` 헤더 `X-Api-Key`, `X-Api-Secret`가 해당 연결의 복호화 값과 일치해야 200, 아니면 401. 라인×제품(라인당 제품 2개 고정 배정)×시간 구간 배열 반환.

- [ ] Tests: 결정성; 불량 합 ≤ inspected; 2000회 표본 평균 포장 불량률 0.5~2% 범위; 라우트에 틀린 시크릿 → 401.
- [ ] Implement, PASS, Commit.

## Task 6: 주기 호출(Pull) + 매핑 + 백필

**Files:** Create `lib/defects.ts`, `lib/pull.ts`, `app/api/cron/pull/route.ts`, `scripts/backfill.ts`; Test `tests/pull.test.ts`

**Interfaces:**
- Consumes: `generateSummary`, `decryptSecret`, `withClaims`.
- Produces: `mapDefectCode(vendorId, raw): Promise<string>`(미매핑 → `'other'`); `pullConnection(connectionId, from: Date, to: Date, fetcher = fetch): Promise<{ok: boolean; upserted: number}>` — 실패 시 최대 3회 재시도(테스트에선 지연 0), 매 시도마다 `connection_call_logs` 1행, 성공 시 `connections.status='ok', last_received_at`, 최종 실패 시 `status='error', last_error`. 요약은 unique 키로 upsert, 자식 defects는 삭제 후 재삽입. `GET /api/cron/pull`(헤더 `Authorization: Bearer $CRON_SECRET`) — 활성 연결마다 직전 1시간 구간 pull. `backfill.ts` — 30일 × 시간 단위.

- [ ] Tests: 정상 pull 후 요약·불량 행 생성, `simulated=true`; 같은 구간 2회 pull → 요약 수 불변; 미등록 코드 `XYZ` → `other`로 저장; fetcher가 2번 실패 후 성공 → call_logs 3행, ok; 4번 실패 → status `error`.
- [ ] Implement, PASS, Commit.

## Task 7: 조회 서비스 + REST v1

**Files:** Create `lib/inspection.ts`, `lib/apiAuth.ts`, `app/api/v1/**/route.ts`; Test `tests/inspection.test.ts`, `tests/api-v1.test.ts`

**Interfaces — Produces:**
- `requireApiKey(req, scope): Promise<{tenantId}>` — 없음/폐기 → 401 JSON `{error:'unauthorized'}`, 범위 부족 → 403.
- `querySummaries(tenantId, {factoryId, lineId?, from, to, groupBy?: 'hour'|'day'|'line'|'product', top?: number}): Promise<SummaryResult>`
  ```ts
  type SummaryResult = { simulated: boolean; from: string; to: string; timezone: 'Asia/Seoul';
    totals: { inspected: number; defects: number; defect_rate: number|null;
              by_category: Record<'packaging'|'foreign'|'process'|'other', {count:number; rate:number|null}> };
    by_type: {code:string; name_ko:string; category:string; count:number; rate:number|null}[]; // count desc
    top: same[] ; groups?: {key:string; label:string; inspected:number; defects:number; defect_rate:number|null}[] }
  ```
  rate = count / inspected (소수 6자리), inspected 0이면 null. hour/day 버킷은 KST.
- REST: `GET /api/v1/factories`, `/api/v1/factories/{id}/lines`, `/api/v1/defect-types`(read:master), `/api/v1/inspection-summaries?factory_id&line_id&from&to&group_by&top`(read:inspection; `from`/`to` 미지정 시 이번 주 KST 월요일 00:00~now).
- [ ] Tests: 고정 데이터(inspected 1000, seal 10, metal 1) → defect_rate 0.011, packaging rate 0.01, foreign 0.001, top[0].code `packaging.seal`; 빈 기간 → rate null, 200; day 버킷이 KST 자정 기준(UTC 15:00 경계); 테넌트 B 키로 A 공장 조회 → 데이터 0; 폐기 키 → 401; read:master만 있는 키로 inspection → 403.
- [ ] Implement, PASS, Commit.

## Task 8: 로그인 + 앱 셸

**Files:** Create `middleware.ts`, `lib/supabase.ts`, `lib/session.ts`, `app/login/page.tsx`, `app/(app)/layout.tsx`

**Interfaces — Produces:** `requireOperator(): Promise<{email, role}>` — Supabase 세션 사용자의 user_id가 `operator_users`에 없으면 `/login`으로. 서버 컴포넌트는 `withClaims({app_role:'operator', email}, …)`로 쿼리. 좌측 내비: 벤더사 관리 / 협력사 API 관리 / 자체 API 관리 / 검색 키워드. 상단에 "시뮬레이션 데이터 포함" 배지.

- [ ] 수동 검증: `npm -w apps/hub run dev` → `/vendors` 접근 시 `/login`으로 리다이렉트, 등록된 운영자로 로그인 후 레이아웃 표시. `next build` 성공. Commit.

## Task 9: 벤더사 관리(CRM) 화면

**Files:** Create `app/(app)/vendors/page.tsx`, `vendors/[id]/page.tsx`, `vendors/new/page.tsx`, `vendors/actions.ts`; Test `tests/vendor-actions.test.ts`

**Interfaces — Produces:** server actions `createVendor(form)`, `updateVendor(id, form)`, `changeVendorStatus(id, to)`(history 행 + audit_logs), `addContact(vendorId, form)`, `addContactLog(vendorId, form)`. 상태 라벨: review 검토, contacting 컨택 중, promising 유망, partner 협력 중, dropped 보류/탈락. 연동 방식 라벨: REST API, Punchout, EDI, 파일, 없음, 미확인.
- 목록: 상태 탭 + 카테고리/산업 필터 + 검색, 열(업체명, 주요 제품, 고객사, 연동 방식, 접근 조건, 상태, 출처 배지 `자동검색·미검증`).
- 상세: 기본정보 편집, 연락처 목록(미검증이면 경고 배지), 컨택 기록 타임라인, 상태 변경 이력, 발견 기록.
- [ ] Tests: changeVendorStatus → status 갱신 + history 1행 + audit 1행; createVendor 수동 → source `manual`, verified true, domain_norm 정규화(`https://www.Saige.ai/` → `saige.ai`).
- [ ] Implement, PASS, 화면 수동 확인, Commit.

## Task 10: 협력사 API 관리 화면

**Files:** Create `app/(app)/partners/page.tsx`, `partners/[vendorId]/page.tsx`, `partners/actions.ts`; Test `tests/partner-actions.test.ts`

**Interfaces — Produces:** `createVendorApi`, `moveVendorApiStage(id, stage)`, `createConnection(form)`, `rotateCredentials(connectionId, {apiKey, secret, expiresAt?})`(암호화 저장, audit), `runPullNow(connectionId)`(직전 1시간 pull).
- 목록: `partner` 상태 벤더만. 벤더별 API 칸반(Backlog/Dev/Done 3열, 이동 버튼).
- 연결 표: 공장, API, 환경, 상태 배지, `시뮬레이션` 배지, 키 `••••1234`, 만료일, 마지막 수신, 최근 7일 일별 호출/실패 수(작은 막대), 마지막 오류. "지금 호출" 버튼.
- [ ] Tests: `partner`가 아닌 벤더에 createVendorApi → 오류; rotateCredentials 후 DB에 평문 없음, last4 갱신; 페이지 데이터 로더 결과에 평문 키 필드가 없음.
- [ ] Implement, PASS, Commit.

## Task 11: MES AI 어시스턴트(별도 앱)

**Files:** Create `apps/mes-assistant/lib/hubClient.ts`, `lib/questions.ts`, `app/page.tsx`, `app/api/ask/route.ts`; Test `apps/mes-assistant/tests/questions.test.ts`

**Interfaces:** Consumes REST v1(Task 7). env `HUB_BASE_URL`, `HUB_API_KEY`(서버 전용).
- Produces: `PRESETS: {id: 'weekly_line'|'foreign_spike'|'top_defects'|'line_compare'; label: string}[]`, `answer(presetId, params:{factoryId, lineId?, from?, to?}, client): Promise<{text: string; table: Row[]; chart?: {x:string; y:number}[]; calls: {method:string; url:string; status:number; body:unknown}[]; simulated: boolean}>`.
- 프리셋 문구: "이번 주 {라인} 포장 불량률과 주요 이물 종류", "최근 7일 이물이 급증한 시간대가 있었나?"(hour 그룹, 이물률이 중앙값의 5배 이상인 구간), "이번 주 불량 유형 Top 5", "라인별 불량률 비교".
- 템플릿 예: `이번 주 {라인}에서 {inspected}개를 검사해 포장 불량률은 {pkg}%, 이물 비율은 {fm}%입니다. 주요 이물은 {top1}({n1}건), {top2}({n2}건)입니다.` 데이터 없음 → `해당 기간에 수집된 검사 데이터가 없습니다.`
- 화면: 채팅 말풍선, 프리셋 버튼 + 공장/라인/기간 선택, 비활성 입력창("LLM 연결 시 활성화"), 응답마다 표/차트 + "호출한 API 보기"(JSON 펼침), 상단 고정 문구 "판틀 공식 제품 아님 · 입사 과제 컨셉 데모", 배지 "응답 문장은 템플릿, 데이터는 허브 API 실조회", "시뮬레이션 데이터".
- [ ] Tests(가짜 client): weekly_line 문장에 퍼센트 2자리 반올림 값 포함; 빈 데이터 → 없음 문장; foreign_spike가 주입한 이상 구간을 찾음; calls에 API 키가 포함되지 않음.
- [ ] Implement, PASS, 로컬에서 허브와 연결 수동 확인, Commit.

## Task 12: 배포 (P0 끝)

- [ ] Supabase: 사용자 개인 조직에 무료 프로젝트 생성(MCP `create_project`, 비용 확인 후), 마이그레이션 적용, Auth에 운영자 사용자 생성(사용자 직접 또는 안내), `seed-demo.ts` + `backfill.ts` 실행.
- [ ] 호스팅(사용자 결정): Cloudflare Workers, `@opennextjs/cloudflare`. 허브 = 기존 워커 `amplab` 덮어쓰기 → https://amplab.radiostar11.workers.dev/ (현재 Hello World). 어시스턴트 = 새 워커 `amplab-assistant` → https://amplab-assistant.radiostar11.workers.dev/. 주기 호출 = 작은 워커 `amplab-cron`(Cron Trigger `0 * * * *`, `scheduled`에서 허브 `/api/cron/pull` 호출). `wrangler.jsonc`에 `compatibility_flags: ["nodejs_compat"]`. 비밀은 `wrangler secret put`: `DATABASE_URL`(Supabase pooler 6543, IPv4), `CREDENTIALS_ENC_KEY`, `CRON_SECRET`, `INTERNAL_TOKEN`, `HUB_API_KEY`; vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `HUB_BASE_URL`. Cloudflare API 토큰은 `request_credential`(api.cloudflare.com)로 받는다.
- [ ] 제약: Workers 무료 플랜은 요청당 CPU 10ms·워커 3MiB(압축) 제한 → 배포 후 주요 페이지 5회씩 호출해 1102 오류 없는지 확인. 초과 시 유료($5/월) 전환이 유일한 확실한 해법(사용자 결정 필요).
- [ ] 리허설 체크리스트 `docs/demo-runbook.md`: 시연 순서(CRM → 협력사 연결 → 지금 호출 → 어시스턴트 질문 4개 → 리스크 1장), 전날 Supabase 일시정지 확인.

## Task 13 (P1): 자체 API 관리 화면 + MCP

**Files:** `app/(app)/self-api/page.tsx`, `self-api/actions.ts`, `app/api/mcp/route.ts`; Test `tests/mcp.test.ts`
- 키 발급(이름, 테넌트, 범위 체크박스, 평문 1회 표시)/폐기, 키별 호출 수·마지막 사용, 엔드포인트 문서(예시 curl).
- MCP(Streamable HTTP, `@modelcontextprotocol/sdk`, stateless): 도구 `list_factories_and_lines`, `list_defect_types`, `get_defect_summary(factory_id, line_id?, from?, to?, group_by?)`, `get_top_defects(factory_id, line_id?, from?, to?, limit=5)` — 모두 `querySummaries` 재사용, `Authorization: Bearer <api key>`.
- [ ] Tests: tools/list에 4개; get_defect_summary 결과가 REST와 동일; 키 없음 → 401. Commit.

## Task 14 (P1): 업체 자동 검색

**Files:** `lib/discovery.ts`, `app/api/internal/**`, `app/(app)/keywords/page.tsx`, `docs/scheduled-search-task.md`; Test `tests/discovery.test.ts`
- `normalizeDomain(url): string|null`, `normalizeName(name): string`(소문자, 공백·`(주)`·`주식회사`·`inc`·`co.,ltd` 제거), `registerDiscoveries(runId, items: {name, website?, main_products?, known_customers?, categories?, contacts?: {...}[], source_url, keyword}[]): Promise<{created:number; duplicates:number}>` — 도메인 우선, 없으면 이름으로 중복 판정; 신규는 status review, source auto_search, verified false; source_url 없으면 거부.
- 내부 API 인증 `Authorization: Bearer $INTERNAL_TOKEN`. 키워드 화면: CRUD, 마지막 실행, 실행별 신규/중복 수.
- 예약 작업: 월·목 KST 오전, `create_trigger`(새 세션 모드)로 생성, 토큰은 `request_credential`로 환경 비밀 저장. 시연 전 1회 수동 실행.
- [ ] Tests: 같은 도메인 2건 → created 1, duplicates 1 + discovery 2행; source_url 누락 → 400; `(주)세이지` vs `세이지` → 중복. Commit.
