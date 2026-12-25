import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { startCompanyAction } from "@/app/company/actions";
import { currentMember, currentUser } from "@/company/session";
import { CompanyForm } from "@/components/company-form";
import { countryOptions } from "@/lib/places";

export const metadata: Metadata = { title: "Add your company" };

export default async function StartPage() {
  if (!(await currentUser())) redirect("/sign-in");
  if (await currentMember()) redirect("/company");
  return (
    <>
      <h1>Add your company</h1>
      <p>
        Visitors see these details beside your jobs. Nothing is public until you
        publish a job. If your company is already here, ask its owner for an
        invitation link instead.
      </p>
      <CompanyForm
        action={startCompanyAction}
        countries={countryOptions()}
        button="Add company"
      />
    </>
  );
}
