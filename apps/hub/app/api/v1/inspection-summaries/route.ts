import { requireApiKey, isUuid } from "@/lib/apiAuth";
import { querySummaries, thisWeekKst, type GroupBy } from "@/lib/inspection";

export const dynamic = "force-dynamic";
const GROUPS = ["hour", "day", "line", "product"];

export async function GET(req: Request) {
  const a = await requireApiKey(req, "read:inspection");
  if (a instanceof Response) return a;
  const u = new URL(req.url).searchParams;
  const factoryId = u.get("factory_id");
  const lineId = u.get("line_id");
  const groupBy = u.get("group_by");
  const week = thisWeekKst();
  const from = u.get("from") ? new Date(u.get("from")!) : week.from;
  const to = u.get("to") ? new Date(u.get("to")!) : week.to;
  const top = u.get("top") ? Number(u.get("top")) : 5;
  if (!isUuid(factoryId) || (lineId && !isUuid(lineId)) || isNaN(+from) || isNaN(+to) || to <= from
      || (groupBy && !GROUPS.includes(groupBy)) || !Number.isInteger(top) || top < 1 || top > 50) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const r = await querySummaries(a.tenantId, { factoryId, lineId: lineId ?? undefined, from, to,
    groupBy: (groupBy as GroupBy) ?? undefined, top });
  return Response.json(r);
}
