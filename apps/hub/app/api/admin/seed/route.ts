import { checkCronSecret } from "@/lib/cronAuth";
import { seedDemo } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = checkCronSecret(req);
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  const adminEmail = typeof b.adminEmail === "string" && b.adminEmail.includes("@") ? b.adminEmail.trim().toLowerCase() : undefined;
  return Response.json(await seedDemo({ adminEmail }));
}
