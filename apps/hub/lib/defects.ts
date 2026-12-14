import type { PoolClient } from "pg";
import { withClaims } from "./db";

export async function loadMappings(c: PoolClient, vendorId: string): Promise<Map<string, string>> {
  const r = await c.query("select raw_code, defect_code from vendor_defect_mappings where vendor_id=$1", [vendorId]);
  return new Map(r.rows.map((x) => [x.raw_code, x.defect_code]));
}

/** Vendor raw defect code → standard code; unmapped codes become 'other'. */
export async function mapDefectCode(vendorId: string, raw: string): Promise<string> {
  const m = await withClaims({ app_role: "service" }, (c) => loadMappings(c, vendorId));
  return m.get(raw) ?? "other";
}
