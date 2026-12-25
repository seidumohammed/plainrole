"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <>
      <title>Something went wrong | Plainrole</title>
      <h1>This page did not load</h1>
      <p>The problem is on our side. Trying again often works.</p>
      <button className="button" onClick={reset}>
        Try again
      </button>
    </>
  );
}
