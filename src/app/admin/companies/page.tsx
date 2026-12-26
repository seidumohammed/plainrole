import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listCompanies } from "@/admin/moderate";
import { requireAdmin } from "@/admin/session";
import { readStanding, standingLabel } from "@/admin/words";
import { getDb } from "@/db";
import { countryName, dayIn, formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Companies to check" };

export default async function AdminCompaniesPage({
  searchParams,
}: PageProps<"/admin/companies">) {
  await requireAdmin();
  const asked = (await searchParams).standing;
  const standing = asked === undefined ? "waiting" : readStanding(asked);
  if (!standing) notFound();
  const companies = await listCompanies(getDb(), standing);
  return (
    <>
      <h1>Companies</h1>
      <nav aria-label="Decision">
        <ul className="steps">
          {Object.entries(standingLabel).map(([value, label]) => (
            <li key={value}>
              <Link
                href={`/admin/companies?standing=${value}`}
                aria-current={value === standing ? "true" : undefined}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {companies.length === 0 && <p>No companies here.</p>}
      <ul className="plain-list people">
        {companies.map((company) => (
          <li key={company.id}>
            <Link href={`/admin/companies/${company.id}`}>{company.name}</Link>
            <span className="quiet">
              {company.city}, {countryName(company.country)}. Joined{" "}
              {formatDate(dayIn("UTC", company.createdAt))}.{" "}
              {company.published === 0
                ? "No job published yet"
                : `Jobs published: ${company.published}`}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
