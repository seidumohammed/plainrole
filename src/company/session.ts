import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { getDb } from "@/db";
import { areaIsOpen } from "@/lib/settings";
import { getAuth } from "./auth";
import { can, NotAllowed, type Action, type Member } from "./roles";
import { findMember } from "./team";

/**
 * Sends everyone away while the area is closed. "connection" makes the page
 * wait for a real visitor. Otherwise the answer could be fixed while the site
 * is being built, and switching the area on later would change nothing.
 */
export async function requireOpenArea() {
  await connection();
  if (!areaIsOpen()) redirect("/employers");
}

/** The signed-in person with a confirmed address, or null. Asked once for each request. */
export const currentUser = cache(async () => {
  await requireOpenArea();
  const session = await getAuth().api.getSession({ headers: await headers() });
  return session?.user.emailVerified ? session.user : null;
});

const findOwnMember = cache((userId: string) => findMember(getDb(), userId));

export async function currentMember(): Promise<Member | null> {
  const user = await currentUser();
  return user && findOwnMember(user.id);
}

/**
 * The start of every private page and action. The company always comes from
 * here, never from an address or a form.
 */
export async function requireMember(action?: Action): Promise<Member> {
  if (!(await currentUser())) redirect("/sign-in");
  const member = await currentMember();
  if (!member) redirect("/company/start");
  if (member.standing === "blocked") redirect("/company/blocked");
  if (action && !can(member.role, action)) notFound();
  return member;
}

/** Answers "not found" when a rule deeper down refuses. */
export async function orNotFound<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof NotAllowed) notFound();
    throw error;
  }
}
