"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { asOperator, requireOperator } from "@/lib/session";
import { addCredential, rotateCredential, revokeCredential } from "@/lib/customerCredentials";
import {
  createCustomer, updateCustomer, changeCustomerStage, setCustomerContact, addCustomerLog,
  addCustomerVendor, removeCustomerVendor, type Stage,
} from "@/lib/customers";

const s = (f: FormData, k: string) => String(f.get(k) ?? "");
const input = (f: FormData) => ({ name: s(f, "name"), website: s(f, "website"), main_items: s(f, "main_items") });

export type FormState = { error?: string; ok?: number } | null;

export async function createCustomerAction(_: FormState, f: FormData): Promise<FormState> {
  const op = await requireOperator();
  let id: string;
  try {
    id = await asOperator(async (c) => {
      const id = await createCustomer(c, op.email, input(f));
      for (const slot of [1, 2] as const) {
        await setCustomerContact(c, id, slot, { name: s(f, `c${slot}_name`), title: s(f, `c${slot}_title`), email: s(f, `c${slot}_email`), phone: s(f, `c${slot}_phone`) });
      }
      return id;
    });
  } catch (e) { return { error: (e as Error).message }; }
  redirect(`/customers/${id}`);
}

async function act(id: string, fn: (email: string) => Promise<void>) {
  const op = await requireOperator();
  await fn(op.email);
  revalidatePath(`/customers/${id}`);
  revalidatePath("/customers");
}

export async function updateCustomerAction(id: string, _: FormState, f: FormData): Promise<FormState> {
  try { await act(id, (a) => asOperator((c) => updateCustomer(c, a, id, input(f)))); } catch (e) { return { error: (e as Error).message }; }
  return null;
}
export async function changeStageAction(id: string, f: FormData) {
  await act(id, (a) => asOperator((c) => changeCustomerStage(c, a, id, s(f, "stage") as Stage)));
}
export async function setContactAction(id: string, slot: 1 | 2, f: FormData) {
  await act(id, () => asOperator((c) => setCustomerContact(c, id, slot, { name: s(f, "name"), title: s(f, "title"), email: s(f, "email"), phone: s(f, "phone") })));
}
export async function addLogAction(id: string, _: FormState, f: FormData): Promise<FormState> {
  try {
    await act(id, (a) => asOperator((c) => addCustomerLog(c, a, id, { method: s(f, "method"), body: s(f, "body"), next_action: s(f, "next_action"), next_action_due: s(f, "next_action_due") })));
  } catch (e) { return { error: (e as Error).message }; }
  return null;
}
export async function addVendorAction(id: string, f: FormData) {
  const names = s(f, "vendor_name").split(/[,\n]+/).map((x) => x.trim()).filter(Boolean);
  await act(id, (a) => asOperator(async (c) => { for (const n of names) await addCustomerVendor(c, a, id, n); }));
}
export async function removeVendorAction(id: string, linkId: string) {
  await act(id, (a) => asOperator((c) => removeCustomerVendor(c, a, linkId)));
}


export async function addCredentialAction(id: string, _: FormState, f: FormData): Promise<FormState> {
  try {
    await act(id, (a) => asOperator((c) => addCredential(c, a, id, {
      vendor_name: s(f, "vendor_name"), environment: s(f, "environment"), auth_type: s(f, "auth_type"),
      base_url: s(f, "base_url"), token_url: s(f, "token_url"), scopes: s(f, "scopes"), key: s(f, "key"), secret: s(f, "secret"),
      expires_at: s(f, "expires_at"), consent_at: s(f, "consent_at"), consent_by: s(f, "consent_by"), memo: s(f, "memo"),
    })));
  } catch (e) { return { error: (e as Error).message }; }
  return { ok: Date.now() };
}
export async function rotateCredentialAction(id: string, credId: string, _: FormState, f: FormData): Promise<FormState> {
  try {
    await act(id, (a) => asOperator((c) => rotateCredential(c, a, credId, { key: s(f, "key"), secret: s(f, "secret"), expires_at: s(f, "expires_at") })));
  } catch (e) { return { error: (e as Error).message }; }
  return { ok: Date.now() };
}
export async function revokeCredentialAction(id: string, credId: string) {
  await act(id, (a) => asOperator((c) => revokeCredential(c, a, credId)));
}
