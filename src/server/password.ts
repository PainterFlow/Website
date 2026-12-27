import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 40, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function credentials(password: string) {
  const salt = randomBytes(24).toString("base64url");
  const key = await derive(password, salt);
  // Keep the ID separate from the bytes used for authentication.
  const id = (key.readBigInt64BE() | -(1n << 63n)).toString();
  return { id, salt, verifier: key.subarray(8).toString("hex") };
}

export async function matches(password: string, account?: { salt: string; verifier: string }) {
  const key = await derive(password, account?.salt ?? "0".repeat(32));
  return timingSafeEqual(key.subarray(8), Buffer.from(account?.verifier ?? "0".repeat(64), "hex")) && !!account;
}
