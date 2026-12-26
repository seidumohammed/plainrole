/** Next.js runs this once, when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const {
    alertsAreOpen,
    applicationsAreOpen,
    areaIsOpen,
    outsideSources,
    siteSecret,
  } = await import("@/lib/settings");
  // A mistake in this setting should stop the start, not the first sign-in.
  (await import("@/admin/admins")).readAdmins();
  const names = outsideSources();
  if (names.length > 0) {
    const [
      { getDb },
      { himalayas },
      { jobicy },
      { teachingVacancies },
      { startSource },
    ] = await Promise.all([
      import("@/db"),
      import("@/sources/himalayas"),
      import("@/sources/jobicy"),
      import("@/sources/teaching-vacancies"),
      import("@/sources/refresh"),
    ]);
    // A new platform needs a reader, a line here and one in sources/names.ts.
    const readers = {
      himalayas,
      jobicy,
      "teaching-vacancies": teachingVacancies,
    };
    for (const name of names) startSource(getDb(), readers[name]());
  }
  // Only job alerts and the company area send email or keep files.
  if (!areaIsOpen() && !alertsAreOpen()) return;
  // Better to refuse to start than to fail when the first person signs up.
  siteSecret();
  const [{ getDb }, email, { startWorker }, { findStore }, { findScan }, cvs] =
    await Promise.all([
      import("@/db"),
      import("@/email/send"),
      import("@/email/worker"),
      import("@/applications/store"),
      import("@/applications/scan"),
      import("@/applications/files"),
    ]);
  const send = email.chooseSend();
  startWorker(getDb(), send);
  if (alertsAreOpen())
    (await import("@/alerts/worker")).startAlertWorker(getDb());
  if (!areaIsOpen()) return;
  const store = findStore();
  const scan = findScan();
  if (applicationsAreOpen()) {
    if (!store) throw new Error("APPLICATIONS is on, but storage is not set");
    if (!scan) throw new Error("APPLICATIONS is on without a virus scanner");
  }
  // Also when applications are closed, so old files are still deleted.
  if (store) cvs.startFileWorker(getDb(), store, scan);
}
