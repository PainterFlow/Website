import { createCipheriv, createDecipheriv, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 40, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

// Optional for manager-issued passwords only. Never capture passwords submitted at login.
const encoded = process.env.ISSUED_PASSWORD_KEY?.trim();
const key = encoded && /^[a-f0-9]{64}$/i.test(encoded) ? Buffer.from(encoded, "hex") : null;
export const viewingEnabled = !!key;

function seal(password: string, salt: string) {
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(salt));
  const body = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function issuedPassword(value: string | null, salt: string) {
  if (!key || !value) return;
  const bytes = Buffer.from(value, "base64");
  try {
    const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    cipher.setAAD(Buffer.from(salt));
    cipher.setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString("utf8");
  } catch {
    return;
  }
}

export async function credentials(password: string) {
  const salt = randomBytes(24).toString("base64url");
  const key = await derive(password, salt);
  return { salt, issued_password: seal(password, salt), verifier: key.subarray(8).toString("hex") };
}

export async function matches(password: string, account?: { salt: string; verifier: string }) {
  const key = await derive(password, account?.salt ?? "0".repeat(32));
  return timingSafeEqual(key.subarray(8), Buffer.from(account?.verifier ?? "0".repeat(64), "hex")) && !!account;
}
