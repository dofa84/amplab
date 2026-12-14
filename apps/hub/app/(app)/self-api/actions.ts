"use server";
import { revalidatePath } from "next/cache";
import { asOperator, requireOperator } from "@/lib/session";
import { issueKeyAsOperator, revokeApiKey } from "@/lib/selfApi";

export type IssueState = { plaintext?: string; name?: string; error?: string } | null;

/** Returns the new key once; it is never stored or shown again. */
export async function issueKeyAction(_: IssueState, f: FormData): Promise<IssueState> {
  const op = await requireOperator();
  try {
    const name = String(f.get("name") ?? "");
    const { plaintext } = await asOperator((c) => issueKeyAsOperator(c, {
      tenantId: String(f.get("tenant_id") ?? ""), name, scopes: f.getAll("scopes").map(String), actor: op.email,
    }));
    revalidatePath("/self-api");
    return { plaintext, name };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "발급에 실패했습니다" };
  }
}

export async function revokeKeyAction(id: string) {
  const op = await requireOperator();
  await asOperator((c) => revokeApiKey(c, id, op.email));
  revalidatePath("/self-api");
}
