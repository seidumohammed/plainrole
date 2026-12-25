import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <h1>We could not find that page</h1>
      <p>The address may be wrong, or the job may have been removed.</p>
      <p>
        <Link href="/jobs">See all open jobs</Link>
      </p>
    </>
  );
}
