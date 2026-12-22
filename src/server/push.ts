import { sendNotification } from "web-push";
import { origin } from "./auth";
import { db } from "./db";

const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = process.env;
export const vapid = publicKey && privateKey && subject ? { publicKey, privateKey, subject } : undefined;

export async function notifyPost(slug: string, title: string) {
  if (!vapid) return;
  const sql = db();
  const subscribers = await sql<{ endpoint: string; p256dh: string; auth: string }[]>
    `SELECT endpoint, p256dh, auth FROM post_push WHERE origin = ${origin}`;
  const payload = JSON.stringify({ slug, title });
  for (let i = 0; i < subscribers.length; i += 10) {
    await Promise.all(subscribers.slice(i, i + 10).map(async ({ endpoint, ...keys }) => {
      try {
        await sendNotification({ endpoint, keys }, payload, { vapidDetails: vapid, timeout: 5000, TTL: 86400 });
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await sql`DELETE FROM post_push WHERE origin = ${origin} AND endpoint = ${endpoint}`;
        } else console.warn("Post push failed", status);
      }
    }));
  }
}
