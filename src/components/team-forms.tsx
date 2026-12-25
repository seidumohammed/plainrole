"use client";

import { useState } from "react";
import { changeMemberAction, inviteAction } from "@/app/company/actions";
import { roleHelp, roleLabel } from "@/company/roles";
import type { Role } from "@/db/schema";
import { ActionForm, SelectField, TextField } from "./form";

const roles = Object.entries(roleLabel).map(([value, label]) => ({
  value,
  label,
}));

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <p className="copy-link">
      <label>
        <span className="sr-only">Invitation link</span>
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
      </label>
      <button
        type="button"
        className="button second"
        onClick={async () => {
          await navigator.clipboard.writeText(link).then(
            () => setCopied(true),
            () => setCopied(false),
          );
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </p>
  );
}

export function InviteForm() {
  return (
    <ActionForm action={inviteAction} className="long-form">
      {({ errors, link }, busy) => (
        <>
          {link && <CopyLink key={link} link={link} />}
          <div className="pair">
            <TextField
              name="email"
              label="Their work email"
              type="email"
              error={errors.email}
            />
            <SelectField
              name="role"
              label="Role"
              value="recruiter"
              options={roles}
              error={errors.role}
            />
          </div>
          <dl className="role-help quiet">
            {roles.map(({ value, label }) => (
              <div key={value}>
                <dt>{label}</dt>
                <dd>{roleHelp[value as Role]}</dd>
              </div>
            ))}
          </dl>
          <button className="button" disabled={busy}>
            Make invitation link
          </button>
        </>
      )}
    </ActionForm>
  );
}

export function MemberForm({
  userId,
  name,
  role,
}: {
  userId: string;
  name: string;
  role: Role;
}) {
  return (
    <ActionForm
      action={changeMemberAction.bind(null, userId)}
      className="member-form"
    >
      {(_, busy) => (
        <>
          <label>
            <span className="sr-only">Role of {name}</span>
            <select name="role" defaultValue={role}>
              {roles.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button className="button second" disabled={busy}>
            Save role
          </button>
          <details>
            <summary>
              Remove<span className="sr-only"> {name}</span>
            </summary>
            <button
              className="button danger"
              name="remove"
              value="yes"
              disabled={busy}
            >
              Remove and sign out
            </button>
          </details>
        </>
      )}
    </ActionForm>
  );
}
