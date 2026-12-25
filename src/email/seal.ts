/**
 * Locks the text of a waiting email. It can hold a private link, and a stolen
 * copy of the database must not be enough to use one.
 */
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { siteSecret } from "@/lib/settings";

const key = () =>
  Buffer.from(hkdfSync("sha256", siteSecret(), "", "plainrole email", 32));

// The id is part of the lock, so a text cannot be moved to another email.
export function seal(id: string, text: string): string {
  const start = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), start);
  cipher.setAAD(Buffer.from(id));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([start, cipher.getAuthTag(), body]).toString("base64");
}

/** Throws if the text was changed, or was locked with another secret. */
export function unseal(id: string, sealed: string): string {
  const all = Buffer.from(sealed, "base64");
  const cipher = createDecipheriv("aes-256-gcm", key(), all.subarray(0, 12), {
    authTagLength: 16,
  });
  cipher.setAAD(Buffer.from(id));
  cipher.setAuthTag(all.subarray(12, 28));
  return (
    cipher.update(all.subarray(28), undefined, "utf8") + cipher.final("utf8")
  );
}
