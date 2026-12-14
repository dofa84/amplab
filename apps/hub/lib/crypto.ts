import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function key(): Buffer {
  const hex = process.env.CREDENTIALS_ENC_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("CREDENTIALS_ENC_KEY must be 64 hex chars");
  return Buffer.from(hex, "hex");
}

/** AES-256-GCM; output is base64 "iv.tag.ciphertext". */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString("base64")).join(".");
}

export function decryptSecret(enc: string): string {
  const [iv, tag, ct] = enc.split(".").map((s) => Buffer.from(s, "base64"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
}

export function mask(plain: string): string {
  return "••••" + plain.slice(-4);
}
