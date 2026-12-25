import type { Metadata } from "next";
import { saveCompanyAction } from "@/app/company/actions";
import { requireMember } from "@/company/session";
import { getOwnCompany } from "@/company/team";
import { CompanyForm } from "@/components/company-form";
import { getDb } from "@/db";
import { countryOptions } from "@/lib/places";

export const metadata: Metadata = { title: "Company details" };

export default async function DetailsPage() {
  const member = await requireMember("edit company");
  const { id, slug, createdAt, ...company } = await getOwnCompany(
    getDb(),
    member,
  );
  return (
    <>
      <h1>Company details</h1>
      <p>Visitors see these on your company page and beside your jobs.</p>
      <CompanyForm
        action={saveCompanyAction}
        company={company}
        countries={countryOptions()}
        button="Save details"
      />
    </>
  );
}
