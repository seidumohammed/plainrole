import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { getDb } from "@/db";
import { siteIsLive } from "@/lib/settings";
import { tooMany, tooManyFor } from "@/lib/visitors";
import { readAdmins } from "./admins";
import { endSession, findSession, HOURS, startSession } from "./sessions";

const COOKIE = "plainrole-admin";
const QUARTER = 15 * 60_000;

/** Without administrators in the settings, the area does not exist. */
export async function requireAdminArea() {
  await connection();
  if (readAdmins().length === 0) notFound();
}

export const currentAdmin = cache(async () => {
  await requireAdminArea();
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  return findSession(getDb(), readAdmins(), token);
});

/** The start of every page and action of the administrator area. */
export async function requireAdmin(): Promise<string> {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/sign-in");
  return admin;
}

export async function signIn(given: {
  name: string;
  password: string;
  code: string;
}): Promise<"signed in" | "wrong" | "too many"> {
  await requireAdminArea();
  const from = await headers();
  if (
    tooMany("admin", from, 5, QUARTER) ||
    // Checking a password is slow on purpose, so also limit all of them.
    tooManyFor("every admin", 30, 60_000)
  )
    return "too many";
  const token = await startSession(getDb(), readAdmins(), given);
  if (!token) return "wrong";
  (await cookies()).set(COOKIE, token, {
    path: "/admin",
    httpOnly: true,
    sameSite: "strict",
    secure: siteIsLive() || from.get("x-forwarded-proto") === "https",
    maxAge: HOURS * 3600,
  });
  return "signed in";
}

export async function signOut() {
  const store = await cookies();
  await endSession(getDb(), readAdmins(), store.get(COOKIE)?.value ?? "");
  store.delete({ name: COOKIE, path: "/admin" });
}
