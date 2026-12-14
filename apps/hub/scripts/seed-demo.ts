import { seedDemo } from "../lib/seed";
import { pool } from "../lib/db";

seedDemo({ adminEmail: process.env.SEED_ADMIN_EMAIL }).then(async (r) => {
  console.log("seeded. customer tenant:", r.customerTenantId);
  if (r.apiKeyPlaintext) console.log("Pantl API key (shown once):", r.apiKeyPlaintext);
  await pool.end();
});
