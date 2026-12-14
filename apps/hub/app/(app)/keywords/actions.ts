"use server";
import { revalidatePath } from "next/cache";
import { asOperator, requireOperator } from "@/lib/session";
import { addSource, toggleSource, deleteSource, addKeyword, toggleKeyword, deleteKeyword } from "@/lib/search";

export type FormState = { error?: string; ok?: number } | null;

async function run(fn: (email: string) => Promise<void>): Promise<FormState> {
  const op = await requireOperator();
  try { await fn(op.email); } catch (e) { return { error: (e as Error).message }; }
  revalidatePath("/keywords");
  return { ok: Date.now() };
}

export async function addSourceAction(_: FormState, f: FormData) {
  return run((a) => asOperator((c) => addSource(c, a, { name: String(f.get("name") ?? ""), url: String(f.get("url") ?? "") })));
}
export async function addKeywordAction(_: FormState, f: FormData) {
  // Several keywords at once: one per line or comma-separated.
  const list = String(f.get("keyword") ?? "").split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return { error: "키워드를 입력하세요" };
  return run((a) => asOperator(async (c) => { for (const k of list) await addKeyword(c, a, k); }));
}
export async function toggleSourceAction(id: string) { await run((a) => asOperator((c) => toggleSource(c, id, a))); }
export async function deleteSourceAction(id: string) { await run((a) => asOperator((c) => deleteSource(c, id, a))); }
export async function toggleKeywordAction(id: string) { await run((a) => asOperator((c) => toggleKeyword(c, id, a))); }
export async function deleteKeywordAction(id: string) { await run((a) => asOperator((c) => deleteKeyword(c, id, a))); }
