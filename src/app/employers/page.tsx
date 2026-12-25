import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { areaIsOpen } from "@/company/auth";

export const metadata: Metadata = { title: "For employers" };

export default async function EmployersPage() {
  await connection();
  return (
    <div className="hero">
      <h1>Say the four things people ask first</h1>
      <p>
        Write a job, check it as a visitor would see it, and publish it. A job
        goes public only when its pay, place, hours and closing date are filled
        in.
      </p>
      {areaIsOpen() ? (
        <p className="buttons">
          <Link className="button" href="/register">
            Create an account
          </Link>
          <Link className="button second" href="/sign-in">
            Sign in
          </Link>
        </p>
      ) : (
        <p className="message">
          The company area is not open on this demonstration yet. The{" "}
          <Link href="/jobs">public job list</Link> is.
        </p>
      )}
    </div>
  );
}
