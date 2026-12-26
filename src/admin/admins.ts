/**
 * Who may open the administrator area. They are named in the settings of the
 * server, away from company accounts. So a fault in the company area, or a
 * stolen company password, can never make somebody an administrator.
 */
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { isSecret } from "./code";

export type Admin = {
  name: string;
  salt: string;
  /** A slow fingerprint of the password. The password is kept nowhere. */
  hash: string;
  secret: string;
};

const LENGTH = 32;

const slowHash = (password: string, salt: string) =>
  new Promise<Buffer>((done, fail) =>
    scrypt(
      password.normalize("NFC"),
      Buffer.from(salt, "base64url"),
      LENGTH,
      { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, key) => (error ? fail(error) : done(key)),
    ),
  );

/** ADMINS is one or more of name:salt:hash:secret, with commas between. */
export function readAdmins(setting = process.env.ADMINS ?? ""): Admin[] {
  if (!setting.trim()) return [];
  const admins = setting.split(",").map((entry) => {
    const [name, salt, hash, secret, ...rest] = entry.trim().split(":");
    if (
      !name ||
      !salt ||
      Buffer.from(hash ?? "", "base64url").length !== LENGTH ||
      !isSecret(secret ?? "") ||
      rest.length > 0
    )
      // Never repeats the setting, because this goes to the log.
      throw new Error("ADMINS is not complete. Make it with admin:create");
    return { name, salt, hash: hash!, secret: secret! };
  });
  if (new Set(admins.map(({ name }) => name)).size !== admins.length)
    throw new Error("ADMINS names somebody twice");
  return admins;
}

export async function makeAdmin(
  name: string,
  password: string,
  secret: string,
): Promise<string> {
  const salt = randomBytes(16).toString("base64url");
  const hash = (await slowHash(password, salt)).toString("base64url");
  return [name, salt, hash, secret].join(":");
}

export async function passwordFits(admin: Admin, password: string) {
  return timingSafeEqual(
    await slowHash(password, admin.salt),
    Buffer.from(admin.hash, "base64url"),
  );
}
