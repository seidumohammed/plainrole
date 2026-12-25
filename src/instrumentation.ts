/** Next.js runs this once, when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { areaIsOpen, siteSecret } = await import("@/lib/settings");
  // Every email so far belongs to the company area.
  if (!areaIsOpen()) return;
  // Better to refuse to start than to fail when the first person signs up.
  siteSecret();
  const [{ getDb }, { chooseSend }, { startWorker }] = await Promise.all([
    import("@/db"),
    import("@/email/send"),
    import("@/email/worker"),
  ]);
  startWorker(getDb(), chooseSend());
}
