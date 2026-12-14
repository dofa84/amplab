"use server";
import { revalidatePath } from "next/cache";
import { asOperator, requireOperator } from "@/lib/session";
import { createVendorApi, moveVendorApiStage, createConnection, rotateCredentials, type Stage } from "@/lib/partners";
import { pullConnection } from "@/lib/pull";

export async function createApiAction(vendorId: string, f: FormData) {
  const op = await requireOperator();
  await asOperator((c) => createVendorApi(c, op.email, vendorId, {
    name: String(f.get("name") ?? ""), description: String(f.get("description") ?? ""),
    doc_url: String(f.get("doc_url") ?? ""), auth_type: String(f.get("auth_type") ?? "api_key"),
  }));
  revalidatePath(`/partners/${vendorId}`);
}

export async function moveStageAction(vendorId: string, apiId: string, stage: Stage) {
  const op = await requireOperator();
  await asOperator((c) => moveVendorApiStage(c, op.email, apiId, stage));
  revalidatePath(`/partners/${vendorId}`);
}

export async function createConnectionAction(vendorId: string, f: FormData) {
  const op = await requireOperator();
  await asOperator((c) => createConnection(c, op.email, {
    vendorApiId: String(f.get("vendor_api_id")), factoryId: String(f.get("factory_id")),
    environment: f.get("environment") === "sandbox" ? "sandbox" : "prod",
  }));
  revalidatePath(`/partners/${vendorId}`);
}

export async function rotateAction(vendorId: string, connectionId: string, f: FormData) {
  const op = await requireOperator();
  await asOperator((c) => rotateCredentials(c, op.email, connectionId, {
    apiKey: String(f.get("api_key") ?? ""), secret: String(f.get("secret") ?? ""), expiresAt: String(f.get("expires_at") ?? "") || null,
  }));
  revalidatePath(`/partners/${vendorId}`);
}

export async function pullNowAction(vendorId: string, connectionId: string) {
  await requireOperator();
  const to = new Date(Math.floor(Date.now() / 3600_000) * 3600_000);
  await pullConnection(connectionId, new Date(to.getTime() - 3600_000), to);
  revalidatePath(`/partners/${vendorId}`);
}
