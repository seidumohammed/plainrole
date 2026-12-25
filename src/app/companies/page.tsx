import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getDb } from "@/db";
import { listCompanies } from "@/db/queries";
import { countryName } from "@/lib/format";

export const metadata: Metadata = { title: "Companies" };

export default async function CompaniesPage() {
  await connection();
  const companies = await listCompanies(getDb());
  return (
    <>
      <h1>Companies</h1>
      {companies.length === 0 && (
        <p>
          No company has posted its own jobs here yet.{" "}
          <Link href="/jobs">See all jobs</Link>.
        </p>
      )}
      <ul className="company-grid">
        {companies.map((company) => (
          <li key={company.slug}>
            <h2>
              <Link href={`/companies/${company.slug}`}>{company.name}</Link>
            </h2>
            <p>{company.tagline}</p>
            <p className="quiet">
              {company.industry}, {company.city}, {countryName(company.country)}
            </p>
            <p className="quiet">
              {company.openJobs === 1
                ? "1 open job"
                : `${company.openJobs} open jobs`}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
