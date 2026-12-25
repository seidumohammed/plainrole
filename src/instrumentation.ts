/** Next.js runs this once, when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { applicationsAreOpen, areaIsOpen, outsideJobsAreOn, siteSecret } =
    await import("@/lib/settings");
  if (outsideJobsAreOn()) {
    const [{ getDb }, { himalayas }, { startSource }] = await Promise.all([
      import("@/db"),
      import("@/sources/himalayas"),
      import("@/sources/refresh"),
    ]);
    startSource(getDb(), himalayas());
  }
  // Every email and every file belongs to the company area.
  if (!areaIsOpen()) return;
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
  const store = findStore();
  const scan = findScan();
  if (applicationsAreOpen()) {
    if (!store) throw new Error("APPLICATIONS is on, but storage is not set");
    if (!scan) throw new Error("APPLICATIONS is on without a virus scanner");
  }
  startWorker(getDb(), send);
  // Also when applications are closed, so old files are still deleted.
  if (store) cvs.startFileWorker(getDb(), store, scan);
}
