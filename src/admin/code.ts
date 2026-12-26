/**
 * The six-digit code of an authenticator app (RFC 6238). The app and the
 * server share a secret, and both turn it and the time into the same code.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const SECONDS = 30;

export function newSecret(): string {
  // 32 letters of 5 bits each. 256 divides by 32, so every letter is as likely.
  return [...randomBytes(32)].map((byte) => LETTERS[byte % 32]).join("");
}

function secretBytes(secret: string): Buffer {
  let bits = "";
  for (const letter of secret)
    bits += LETTERS.indexOf(letter).toString(2).padStart(5, "0");
  return Buffer.from(
    bits.match(/.{8}/g)!.map((eight) => Number.parseInt(eight, 2)),
  );
}

export const isSecret = (text: string) => /^[A-Z2-7]{32}$/.test(text);

/** Which half minute since 1970 this is. */
export const stepAt = (time: Date) =>
  Math.floor(time.getTime() / 1000 / SECONDS);

export function codeFor(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mixed = createHmac("sha1", secretBytes(secret))
    .update(counter)
    .digest();
  const start = mixed.at(-1)! & 15;
  const number = mixed.readUInt32BE(start) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, "0");
}

/** The half minute that a code belongs to. One either side is accepted. */
export function findStep(secret: string, code: string, now: Date) {
  if (!/^\d{6}$/.test(code)) return null;
  const current = stepAt(now);
  const given = Buffer.from(code);
  return (
    [current, current - 1, current + 1].find((step) =>
      timingSafeEqual(Buffer.from(codeFor(secret, step)), given),
    ) ?? null
  );
}
