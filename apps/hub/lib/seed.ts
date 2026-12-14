import { normalizeName } from "./normalize";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { withClaims } from "./db";
import { encryptSecret } from "./crypto";
import { issueApiKey } from "./apiKeys";

export const DEMO = {
  operatorTenant: "판틀(운영)",
  customerTenant: "데모 식품공장",
  factory: "데모 1공장",
  lines: ["1번 라인 봉지 포장", "2번 라인 컵 포장", "3번 라인 박스 포장"],
  products: [
    ["P-RAMEN-BAG", "봉지라면"], ["P-RAMEN-CUP", "컵라면"], ["P-SNACK", "스낵"],
    ["P-RICE", "즉석밥"], ["P-DUMPLING", "냉동만두"],
  ] as const,
};

export const DEMO_VISION_MAPPINGS: Record<string, string> = {
  SEAL_DEF: "packaging.seal", PRINT_DEF: "packaging.print", LABEL_MISS: "packaging.label",
  DATE_OCR: "packaging.ocr", DENT: "packaging.dent", MICRO_CRACK: "packaging.crack",
  FM_METAL: "foreign.metal", FM_PLASTIC: "foreign.nonmetal", FM_HAIR: "foreign.hair",
  FM_INSECT: "foreign.insect", LINE_FALL: "process.fallen",
};

async function one(c: PoolClient, sql: string, p: unknown[]): Promise<string> {
  return (await c.query(sql, p)).rows[0].id;
}

async function upsertVendor(c: PoolClient, tenant: string, v: Record<string, unknown>): Promise<string> {
  const found = await c.query("select id from vendors where tenant_id=$1 and domain_norm=$2", [tenant, v.domain_norm]);
  if (found.rows[0]) return found.rows[0].id;
  return one(c, `insert into vendors(tenant_id,name,website,domain_norm,name_norm,industries,categories,main_products,
      known_customers,integration_methods,access_condition,status,source,verified)
      values ($1,$2,$3,$4,$12,$5,$6,$7,$8,$9,$10,$11,'manual',true) returning id`,
    [tenant, v.name, v.website, v.domain_norm, v.industries, v.categories, v.main_products, v.known_customers,
     v.integration_methods, v.access_condition, v.status, normalizeName(String(v.name))]);
}

/** Idempotent demo seed. Returns the Pantl API key plaintext only when it was created this run. */
export async function seedDemo(opts: { adminEmail?: string } = {}): Promise<{ apiKeyPlaintext: string | null; customerTenantId: string }> {
  const ids = await withClaims({ app_role: "service" }, async (c) => {
    const op = await one(c, `insert into tenants(name,kind) values ($1,'operator')
      on conflict (name) do update set kind=excluded.kind returning id`, [DEMO.operatorTenant]);
    const cust = await one(c, `insert into tenants(name,kind) values ($1,'customer')
      on conflict (name) do update set kind=excluded.kind returning id`, [DEMO.customerTenant]);
    if (opts.adminEmail) {
      await c.query(`insert into operator_users(email, role) values ($1,'admin') on conflict (email) do nothing`, [opts.adminEmail.toLowerCase()]);
    }
    const factory = await one(c, `insert into factories(tenant_id,name) values ($1,$2)
      on conflict (tenant_id,name) do update set name=excluded.name returning id`, [cust, DEMO.factory]);
    for (const l of DEMO.lines) {
      await c.query(`insert into lines(tenant_id,factory_id,name) values ($1,$2,$3) on conflict do nothing`, [cust, factory, l]);
    }
    for (const [code, name] of DEMO.products) {
      await c.query(`insert into products(tenant_id,code,name) values ($1,$2,$3) on conflict do nothing`, [cust, code, name]);
    }

    await upsertVendor(c, op, {
      name: "SAIGE", website: "https://saige.ai", domain_norm: "saige.ai", industries: ["food", "electronics"],
      categories: ["vision"], main_products: "SAIGE VISION(딥러닝 비전검사), SAIGE VIMS(CCTV 공정 모니터링)",
      known_customers: "농심, 오뚜기 (사이트 로고 기준, 미확인)", integration_methods: ["unknown"],
      access_condition: "unknown", status: "promising",
    });
    await upsertVendor(c, op, {
      name: "식품안전나라(식약처)", website: "https://www.foodsafetykorea.go.kr", domain_norm: "foodsafetykorea.go.kr",
      industries: ["food"], categories: ["public_data"], main_products: "품목제조보고, 회수·판매중지, 수입식품 정보 오픈API",
      known_customers: null, integration_methods: ["rest"], access_condition: "public", status: "review",
    });
    const dv = await upsertVendor(c, op, {
      name: "Demo Vision", website: "https://demo-vision.invalid", domain_norm: "demo-vision.invalid",
      industries: ["food"], categories: ["vision"], main_products: "가상 비전검사 벤더 (시뮬레이션 전용)",
      known_customers: "데모 식품공장", integration_methods: ["rest"], access_condition: "partner", status: "partner",
    });
    for (const [raw, code] of Object.entries(DEMO_VISION_MAPPINGS)) {
      await c.query(`insert into vendor_defect_mappings(vendor_id,raw_code,defect_code) values ($1,$2,$3)
        on conflict (vendor_id,raw_code) do nothing`, [dv, raw, code]);
    }
    let api = (await c.query("select id from vendor_apis where vendor_id=$1 and name='검사 요약 API'", [dv])).rows[0]?.id;
    if (!api) {
      api = await one(c, `insert into vendor_apis(tenant_id,vendor_id,name,description,auth_type,data_kind,stage)
        values ($1,$2,'검사 요약 API','라인·제품·시간 구간별 검사 수량과 불량 유형별 건수','api_key','inspection_summary','done') returning id`, [op, dv]);
      await c.query(`insert into vendor_apis(tenant_id,vendor_id,name,description,stage) values
        ($1,$2,'불량 이미지 조회 API','불량 판정 이미지 원본','backlog'),
        ($1,$2,'실시간 알림 Webhook','이물 검출 즉시 알림','dev')`, [op, dv]);
    }
    let conn = (await c.query("select id from connections where vendor_api_id=$1 and factory_id=$2", [api, factory])).rows[0]?.id;
    if (!conn) {
      conn = await one(c, `insert into connections(tenant_id,factory_id,vendor_api_id,environment,status,simulated)
        values ($1,$2,$3,'prod','disconnected',true) returning id`, [cust, factory, api]);
      const k = "dvk_" + randomBytes(12).toString("hex");
      const s = "dvs_" + randomBytes(16).toString("hex");
      await c.query(`insert into connection_credentials(connection_id,tenant_id,api_key_enc,secret_enc,last4_key,last4_secret)
        values ($1,$2,$3,$4,$5,$6)`, [conn, cust, encryptSecret(k), encryptSecret(s), k.slice(-4), s.slice(-4)]);
    }
    const hasKey = (await c.query("select 1 from api_keys where tenant_id=$1", [cust])).rowCount;
    return { cust, hasKey: !!hasKey };
  });
  const apiKeyPlaintext = ids.hasKey
    ? null
    : (await issueApiKey(ids.cust, "판틀 AI (데모)", ["read:master", "read:inspection"])).plaintext;
  return { apiKeyPlaintext, customerTenantId: ids.cust };
}
