import crypto from "node:crypto";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { closeDb, getDb } from "../src/config/db.mjs";
import { env } from "../src/config/env.mjs";
import { hashPassword } from "../src/utils/crypto.mjs";

async function run() {
  const rl = readline.createInterface({ input, output });
  try {
    const emailArg =
      process.env.ADMIN_EMAIL ||
      (await rl.question(`Admin Email (default: ${env.defaultAdminEmail}): `)) ||
      env.defaultAdminEmail;
    const nameArg =
      process.env.ADMIN_NAME ||
      (await rl.question("Admin Name (default: Maison Director): ")) ||
      "Maison Director";
    const passwordArg =
      process.env.ADMIN_PASSWORD ||
      (await rl.question("Admin Password (min 8 chars): "));

    const email = String(emailArg || "").trim().toLowerCase();
    const name = String(nameArg || "").trim() || "Maison Director";
    const password = String(passwordArg || "");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("A valid email address is required.");
    }
    if (password.length < 8) {
      throw new Error("Admin password must be at least 8 characters long.");
    }

    const db = getDb();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);
    const id = `adm-${crypto.randomUUID()}`;

    db.prepare(`
      INSERT INTO users (id, email, password_hash, name, phone, role, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, '', 'ADMIN', 1, ?, ?)
      ON CONFLICT(email) DO UPDATE SET
        password_hash = excluded.password_hash,
        name = excluded.name,
        role = 'ADMIN',
        is_active = 1,
        updated_at = excluded.updated_at
    `).run(id, email, passwordHash, name, now, now);

    const admRow = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (admRow) {
      db.prepare("DELETE FROM sessions WHERE user_id = ? AND role != 'ADMIN'").run(admRow.id);
    }

    console.log(`[seed-admin] Administrator ready for ${email} (bcrypt hash stored)`);
  } finally {
    rl.close();
    closeDb();
  }
}

run().catch((err) => {
  console.error("[seed-admin] Error:", err.message);
  process.exit(1);
});
