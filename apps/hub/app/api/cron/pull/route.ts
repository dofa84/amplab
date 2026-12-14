import { checkCronSecret } from "@/lib/cronAuth";
import { pullAllLastHour } from "@/lib/pull";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = checkCronSecret(req);
  if (denied) return denied;
  return Response.json({ results: await pullAllLastHour() });
}
