import { waitUntil } from "@vercel/functions";
import { notifyDashboard } from "./push";
import type { Sql, TransactionSql } from "postgres";
import type { User } from "./auth";
import { db } from "./db";

export async function audit(sql: Sql | TransactionSql, user: User, action: string, details: object = {}) {
  if (user.admin && !["account_update", "password_history_view", "email_verified", "email_changed", "passkey_added"].includes(action)) return;
  const [event] = await sql`INSERT INTO audit_log (actor, action, details)
    VALUES (${user.username}, ${action}, ${sql.json(JSON.parse(JSON.stringify(details)))}) RETURNING id`;
  return event.id;
}

export async function notify(account: string, message: string, sql: Sql | TransactionSql = db()) {
  await sql`INSERT INTO notifications (recipient, message) VALUES (${account}, ${message})`;
  const [prefs] = await sql`SELECT notifications FROM preferences WHERE account = ${account}`;
  if (prefs?.notifications) push([account]);
}

export async function alertAuditors(message: string) {
  const recipients = await db()`INSERT INTO notifications (recipient, security_alert, message)
    SELECT account, true, ${message} FROM preferences LEFT JOIN accounts ON id = account
    WHERE alerts AND (account = ${process.env.EDITOR_GITHUB_IDS || "0"} OR 'audit_log' = ANY(permissions)) RETURNING recipient`;
  push(recipients.map(row => row.recipient));
}

function push(ids: string[]) {
  waitUntil(notifyDashboard(ids).catch(() => console.warn("Dashboard push failed.")));
}
