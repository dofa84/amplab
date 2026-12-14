import { answer, PRESETS, type PresetId } from "@/lib/questions";
import { hub } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (!PRESETS.some((p) => p.id === b.presetId) || typeof b.factoryId !== "string") {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  try {
    return Response.json(await answer(b.presetId as PresetId, { factoryId: b.factoryId, lineId: b.lineId || undefined }, hub()));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "error" }, { status: 502 });
  }
}
