import type { Metadata } from "next";
import { listEvents } from "@/admin/moderate";
import { requireAdmin } from "@/admin/session";
import { AdminLog } from "@/components/admin-log";
import { getDb } from "@/db";

export const metadata: Metadata = { title: "Log" };

export default async function LogPage() {
  await requireAdmin();
  return (
    <>
      <h1>Log</h1>
      <p>
        The 200 newest entries. Nothing on the site changes or removes them.
      </p>
      <AdminLog events={await listEvents(getDb())} />
    </>
  );
}
