import type { Role, Standing } from "@/db/schema";

/** Someone signed in, with the one company they work for. */
export type Member = {
  userId: string;
  name: string;
  email: string;
  role: Role;
  companyId: string;
  companyName: string;
  companySlug: string;
  standing: Standing;
};

const allowed = {
  "edit jobs": ["owner", "recruiter"],
  // A move is a promise to a person, and later it will send them an email.
  "move applicants": ["owner", "recruiter"],
  "manage team": ["owner"],
  "edit company": ["owner"],
} satisfies Record<string, Role[]>;

export type Action = keyof typeof allowed;

export const can = (role: Role, action: Action) =>
  (allowed[action] as Role[]).includes(role);

export class NotAllowed extends Error {}

/** Every function that changes something calls this first. */
export function insist(member: Member, action: Action) {
  if (!can(member.role, action))
    throw new NotAllowed(`A ${member.role} may not ${action}`);
}

export const roleLabel: Record<Role, string> = {
  owner: "Owner",
  recruiter: "Recruiter",
  hiring_manager: "Hiring manager",
};

export const roleHelp: Record<Role, string> = {
  owner: "Everything, including the team and company details",
  recruiter: "Writes, publishes and closes jobs, and decides about applicants",
  hiring_manager:
    "Reads CVs and writes notes, only for the jobs they are chosen for",
};

export const readRole = (text: string): Role | null =>
  text in roleLabel ? (text as Role) : null;
