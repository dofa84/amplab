import { requireApiKey, isUuid } from "@/lib/apiAuth";
import { withClaims } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireApiKey(req, "read:master");
  if (a instanceof Response) return a;
  const { id } = await ctx.params;
  if (!isUuid(id)) return Response.json({ error: "bad_request" }, { status: 400 });
  const r = await withClaims({ app_role: "api_key", tenant_id: a.tenantId }, (c) =>
    c.query("select id, name from lines where factory_id=$1 order by name", [id]));
  return Response.json({ data: r.rows });
}
