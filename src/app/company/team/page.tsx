import type { Metadata } from "next";
import { cancelInvitationAction } from "@/app/company/actions";
import { can, roleLabel } from "@/company/roles";
import { requireMember } from "@/company/session";
import { listInvitations, listTeam } from "@/company/team";
import { InviteForm, MemberForm } from "@/components/team-forms";
import { getDb } from "@/db";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Team" };

const emailStatus = {
  waiting: "Email on its way",
  sent: "Email sent",
  failed:
    "The email could not be sent. Check the address and invite them again",
  cancelled: "Email stopped",
};

export default async function TeamPage() {
  const member = await requireMember();
  const manages = can(member.role, "manage team");
  const [team, invitations] = await Promise.all([
    listTeam(getDb(), member),
    manages ? listInvitations(getDb(), member) : [],
  ]);
  return (
    <>
      <h1>Team</h1>
      <ul className="plain-list team">
        {team.map((person) => (
          <li key={person.userId}>
            <div>
              <strong>{person.name}</strong>
              {person.userId === member.userId && " (you)"}
              <p className="quiet">{person.email}</p>
            </div>
            {manages ? (
              <MemberForm
                key={person.role}
                userId={person.userId}
                name={person.name}
                role={person.role}
              />
            ) : (
              <span>{roleLabel[person.role]}</span>
            )}
          </li>
        ))}
      </ul>
      {manages && (
        <>
          <h2>Invite someone</h2>
          <InviteForm />
          {invitations.length > 0 && (
            <>
              <h2>Waiting invitations</h2>
              <ul className="plain-list team">
                {invitations.map((row) => (
                  <li key={row.id}>
                    <div>
                      <strong>{row.email}</strong>
                      <p className="quiet">
                        {roleLabel[row.role]}, until{" "}
                        {formatDate(row.expiresAt.toISOString().slice(0, 10))}
                        {row.emailStatus && `. ${emailStatus[row.emailStatus]}`}
                      </p>
                    </div>
                    <form action={cancelInvitationAction.bind(null, row.id)}>
                      <button className="button second">
                        Cancel
                        <span className="sr-only">
                          {" "}
                          the invitation for {row.email}
                        </span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </>
  );
}
