import { requireApiKey } from "@/lib/apiAuth";
import { withClaims } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const a = await requireApiKey(req, "read:master");
  if (a instanceof Response) return a;
  const r = await withClaims({ app_role: "api_key", tenant_id: a.tenantId }, (c) =>
    c.query("select id, name from factories order by name"));
  return Response.json({ data: r.rows });
}
