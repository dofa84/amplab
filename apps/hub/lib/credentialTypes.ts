/** Shared by server and browser: no crypto imports here. */
/** Which fields each auth method needs. keyLabel/secretLabel name the two secret inputs on screen. */
export const AUTH_TYPES = {
  api_key: { label: "API Key", keyLabel: "API Key", secretLabel: null, token: false },
  key_secret: { label: "API Key + Secret", keyLabel: "API Key", secretLabel: "Secret", token: false },
  oauth2: { label: "OAuth2 (Client Credentials)", keyLabel: "Client ID", secretLabel: "Client Secret", token: true },
  basic: { label: "Basic (ID/PW)", keyLabel: "ID", secretLabel: "Password", token: false },
} as const;
export type AuthType = keyof typeof AUTH_TYPES;

export type CredentialInput = {
  vendor_name: string; environment?: string; auth_type: string; base_url?: string; token_url?: string; scopes?: string;
  key: string; secret?: string; expires_at?: string; consent_at: string; consent_by?: string; memo?: string;
};

export type CredentialRow = {
  id: string; vendor_name: string; environment: "prod" | "sandbox"; auth_type: AuthType; base_url: string | null;
  token_url: string | null; scopes: string | null; key_masked: string; secret_masked: string | null;
  expires_at: Date | null; consent_at: Date; consent_by: string | null; memo: string | null;
  status: "active" | "revoked"; created_by: string | null; created_at: Date; rotated_at: Date | null; revoked_at: Date | null;
  expiry: "expired" | "expiring" | "ok" | "none";
};

