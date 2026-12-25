import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { areaIsOpen, getAuth } from "./auth";
import { can, NotAllowed, type Action, type Member } from "./roles";
import { findMember } from "./team";

/** The signed-in person, or null. Asked once for each request. */
export const currentUser = cache(async () => {
  if (!areaIsOpen()) redirect("/employers");
  const session = await getAuth().api.getSession({ headers: await headers() });
  return session?.user ?? null;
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
