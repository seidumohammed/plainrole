/** Companies, their members and invitations. */
import { createHash, randomBytes } from "node:crypto";
import { and, asc, count, eq, gt, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  companies,
  emails,
  invitations,
  jobManagers,
  members,
  sessions,
  users,
  type Role,
} from "@/db/schema";
import { invitationMessage } from "@/email/messages";
import { addEmail, cancelEmail } from "@/email/outbox";
import type { CompanyValues } from "@/lib/company-form";
import { siteUrl } from "@/lib/settings";
import { slugify, uniqueSlug } from "@/lib/slug";
import { isId, refusedRule } from "./errors";
import { insist, roleLabel, type Member } from "./roles";

const INVITATION_DAYS = 7;

/** So a company cannot use us to write to a long list of strangers. */
const INVITATIONS_A_DAY = 20;

/** The one place that decides which company a signed-in person belongs to. */
export async function findMember(
  db: Database,
  userId: string,
): Promise<Member | null> {
  const [found] = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: members.role,
      companyId: companies.id,
      companyName: companies.name,
      companySlug: companies.slug,
      standing: companies.standing,
    })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(companies, eq(companies.id, members.companyId))
    .where(eq(members.userId, userId));
  return found ?? null;
}

/** Makes a company with this person as its owner. False if they have one. */
export async function startCompany(
  db: Database,
  userId: string,
  values: CompanyValues,
): Promise<boolean> {
  const plain = slugify(values.name);
  const [taken] = await db
    .select({ id: companies.id })
    .from(companies)
    .where(eq(companies.slug, plain));
  const slug = plain && !taken ? plain : uniqueSlug(values.name || "company");
  const add = (address: string) =>
    db.transaction(async (tx) => {
      const [company] = await tx
        .insert(companies)
        .values({ ...values, slug: address })
        .returning({ id: companies.id });
      await tx
        .insert(members)
        .values({ userId, companyId: company!.id, role: "owner" });
    });
  try {
    await add(slug);
  } catch (error) {
    const rule = refusedRule(error);
    if (rule === "members_pkey") return false;
    // Two companies with one name, in the same moment.
    if (rule !== "companies_slug_unique") throw error;
    await add(uniqueSlug(values.name));
  }
  return true;
}

export async function getOwnCompany(db: Database, member: Member) {
  const [company] = await db
    .select()
    .from(companies)
    .where(eq(companies.id, member.companyId));
  return company!;
}

/** The address of the public page stays, so shared links keep working. */
export async function saveCompany(
  db: Database,
  member: Member,
  values: CompanyValues,
) {
  insist(member, "edit company");
  const [saved] = await db
    .update(companies)
    .set({
      ...values,
      // Somebody approved the old name. The new one needs a look as well.
      standing: sql`case when ${companies.standing} = 'approved'
        and ${companies.name} <> ${values.name}
        then 'waiting' else ${companies.standing} end`,
    })
    .where(eq(companies.id, member.companyId))
    .returning({ standing: companies.standing });
  return saved!.standing;
}

export function listTeam(db: Database, member: Member) {
  return db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: members.role,
    })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(eq(members.companyId, member.companyId))
    .orderBy(asc(members.joinedAt), asc(users.id));
}

const waiting = and(
  isNull(invitations.usedAt),
  gt(invitations.expiresAt, sql`now()`),
);

export function listInvitations(db: Database, member: Member) {
  insist(member, "manage team");
  return db
    .select({
      id: invitations.id,
      email: invitations.email,
      role: invitations.role,
      expiresAt: invitations.expiresAt,
      emailStatus: emails.status,
    })
    .from(invitations)
    .leftJoin(emails, eq(emails.id, invitations.emailId))
    .where(and(eq(invitations.companyId, member.companyId), waiting))
    .orderBy(asc(invitations.createdAt), asc(invitations.id));
}

const fingerprint = (token: string) =>
  createHash("sha256").update(token).digest("hex");

type Invited = "invited" | "already in team" | "too many";

/**
 * Emails a private link to one address. The invitation and its email are saved
 * together, or not at all. The link itself is never shown to the owner, so
 * having it proves that the address is yours. Inviting the same address again
 * replaces the earlier link.
 */
export async function invite(
  db: Database,
  member: Member,
  email: string,
  role: Role,
): Promise<Invited> {
  insist(member, "manage team");
  const address = email.trim().toLowerCase();
  return db.transaction(async (tx) => {
    // One at a time for each company, so the daily limit is exact.
    const [company] = await tx
      .select({ name: companies.name })
      .from(companies)
      .where(eq(companies.id, member.companyId))
      .for("update");
    const [already] = await tx
      .select({ userId: users.id })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        and(eq(members.companyId, member.companyId), eq(users.email, address)),
      );
    if (already) return "already in team";
    const [today] = await tx
      .select({ total: count() })
      .from(emails)
      .where(
        and(
          eq(emails.companyId, member.companyId),
          eq(emails.kind, "invitation"),
          gt(emails.createdAt, sql`now() - interval '1 day'`),
        ),
      );
    if (today!.total >= INVITATIONS_A_DAY) return "too many";

    const token = randomBytes(32).toString("base64url");
    const emailId = await addEmail(
      tx,
      "invitation",
      address,
      invitationMessage(
        company!.name,
        roleLabel[role],
        `${siteUrl()}/invite/${token}`,
      ),
      { companyId: member.companyId },
    );
    if (!emailId) return "too many";
    const [earlier] = await tx
      .select({ emailId: invitations.emailId })
      .from(invitations)
      .where(
        and(
          eq(invitations.companyId, member.companyId),
          eq(invitations.email, address),
          isNull(invitations.usedAt),
        ),
      );
    if (earlier?.emailId) await cancelEmail(tx, earlier.emailId);
    const changing = {
      role,
      tokenHash: fingerprint(token),
      emailId,
      expiresAt: sql`now() + make_interval(days => ${INVITATION_DAYS})`,
      createdAt: sql`now()`,
    };
    await tx
      .insert(invitations)
      .values({ companyId: member.companyId, email: address, ...changing })
      .onConflictDoUpdate({
        target: [invitations.companyId, invitations.email],
        targetWhere: isNull(invitations.usedAt),
        set: changing,
      });
    return "invited";
  });
}

export async function cancelInvitation(
  db: Database,
  member: Member,
  id: string,
) {
  insist(member, "manage team");
  if (!isId(id)) return;
  await db.transaction(async (tx) => {
    const [gone] = await tx
      .delete(invitations)
      .where(
        and(
          eq(invitations.id, id),
          eq(invitations.companyId, member.companyId),
          isNull(invitations.usedAt),
        ),
      )
      .returning({ emailId: invitations.emailId });
    if (gone?.emailId) await cancelEmail(tx, gone.emailId);
  });
}

/** What a private link offers. Null when it is used, cancelled or too old. */
export async function findInvitation(db: Database, token: string) {
  const [found] = await db
    .select({
      email: invitations.email,
      role: invitations.role,
      companyName: companies.name,
    })
    .from(invitations)
    .innerJoin(companies, eq(companies.id, invitations.companyId))
    .where(and(eq(invitations.tokenHash, fingerprint(token)), waiting));
  return found ?? null;
}

/** Joins a company. The link and the email address must both match. */
export async function acceptInvitation(
  db: Database,
  user: { id: string; email: string },
  token: string,
): Promise<"joined" | "missing" | "has a company"> {
  try {
    return await db.transaction(async (tx) => {
      // Marking the link as used decides who wins if it is opened twice.
      const [used] = await tx
        .update(invitations)
        .set({ usedAt: sql`now()` })
        .where(
          and(
            eq(invitations.tokenHash, fingerprint(token)),
            eq(invitations.email, user.email.toLowerCase()),
            waiting,
          ),
        )
        .returning();
      if (!used) return "missing";
      await tx.insert(members).values({
        userId: user.id,
        companyId: used.companyId,
        role: used.role,
      });
      return "joined";
    });
  } catch (error) {
    if (refusedRule(error) === "members_pkey") return "has a company";
    throw error;
  }
}

type Changed = "done" | "missing" | "last owner";

/**
 * Changes a role, or removes the person when `role` is null. The company row is
 * locked first. Without that, two owners who remove each other at the same
 * moment could leave a company with nobody in charge.
 */
export async function changeMember(
  db: Database,
  member: Member,
  userId: string,
  role: Role | null,
): Promise<Changed> {
  insist(member, "manage team");
  if (!isId(userId)) return "missing";
  return db.transaction(async (tx) => {
    await tx
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.id, member.companyId))
      .for("update");
    const person = and(
      eq(members.userId, userId),
      eq(members.companyId, member.companyId),
    );
    // The person asking may have lost their own role while waiting.
    const [asking] = await tx
      .select({ role: members.role })
      .from(members)
      .where(
        and(
          eq(members.userId, member.userId),
          eq(members.companyId, member.companyId),
        ),
      );
    if (!asking) return "missing";
    insist({ ...member, role: asking.role }, "manage team");
    const [before] = await tx.select().from(members).where(person);
    if (!before) return "missing";
    if (before.role === "owner" && role !== "owner") {
      const [owners] = await tx
        .select({ total: count() })
        .from(members)
        .where(
          and(
            eq(members.companyId, member.companyId),
            eq(members.role, "owner"),
          ),
        );
      if (owners!.total < 2) return "last owner";
    }
    if (role) {
      await tx.update(members).set({ role }).where(person);
      if (role !== "hiring_manager")
        await tx.delete(jobManagers).where(eq(jobManagers.userId, userId));
    } else {
      await tx.delete(members).where(person);
      await tx.delete(sessions).where(eq(sessions.userId, userId));
    }
    return "done";
  });
}
