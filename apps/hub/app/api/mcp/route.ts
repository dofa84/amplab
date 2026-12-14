import { handleMcp } from "@/lib/mcp";

export const dynamic = "force-dynamic";

export const POST = (req: Request) => handleMcp(req);
// Stateless server: no server-initiated stream.
export const GET = () => new Response(null, { status: 405, headers: { allow: "POST" } });
