"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { asOperator, requireOperator } from "@/lib/session";
import { createVendor, updateVendor, changeVendorStatus, addContact, addContactLog, type Status, type VendorInput } from "@/lib/vendors";

function vendorInput(f: FormData): VendorInput {
  return {
    name: String(f.get("name") ?? ""), website: String(f.get("website") ?? ""),
    industries: f.getAll("industries").map(String), categories: f.getAll("categories").map(String),
    main_products: String(f.get("main_products") ?? ""), known_customers: String(f.get("known_customers") ?? ""),
    integration_methods: f.getAll("integration_methods").map(String), access_condition: String(f.get("access_condition") ?? "unknown"),
  };
}

export async function createVendorAction(f: FormData) {
  const op = await requireOperator();
  const id = await asOperator((c) => createVendor(c, op.email, vendorInput(f)));
  redirect(`/vendors/${id}`);
}

export async function updateVendorAction(id: string, f: FormData) {
  const op = await requireOperator();
  await asOperator((c) => updateVendor(c, op.email, id, { ...vendorInput(f), verified: f.get("verified") === "on" }));
  revalidatePath(`/vendors/${id}`);
}

export async function changeStatusAction(id: string, f: FormData) {
  const op = await requireOperator();
  await asOperator((c) => changeVendorStatus(c, op.email, id, String(f.get("status")) as Status));
  revalidatePath(`/vendors/${id}`);
  revalidatePath("/vendors");
}

export async function addContactAction(id: string, f: FormData) {
  await asOperator((c) => addContact(c, id, Object.fromEntries(["name", "title", "email", "phone"].map((k) => [k, String(f.get(k) ?? "")]))));
  revalidatePath(`/vendors/${id}`);
}

export async function addContactLogAction(id: string, f: FormData) {
  const op = await requireOperator();
  await asOperator((c) => addContactLog(c, op.email, id, {
    method: String(f.get("method") ?? ""), body: String(f.get("body") ?? ""),
    next_action: String(f.get("next_action") ?? ""), next_action_due: String(f.get("next_action_due") ?? "") || undefined,
  }));
  revalidatePath(`/vendors/${id}`);
}
