/** Makes the local user and databases. Safe to run again. */
import { Client } from "pg";
import { setting } from "./env";

const admin = new Client({ connectionString: setting("ADMIN_DATABASE_URL") });
await admin.connect();
const exists = async (query: string, name: string) =>
  ((await admin.query(query, [name])).rowCount ?? 0) > 0;

if (!(await exists("select 1 from pg_roles where rolname = $1", "plainrole")))
  await admin.query("create role plainrole login password 'plainrole_dev'");

for (const name of [
  "plainrole",
  "plainrole_test",
  "plainrole_company",
  "plainrole_email",
  "plainrole_apply",
  "plainrole_admin",
  "plainrole_notify",
  "plainrole_e2e",
  "plainrole_speed",
]) {
  if (await exists("select 1 from pg_database where datname = $1", name))
    continue;
  await admin.query(`create database ${name} owner plainrole`);
  console.log(`Created ${name}`);
}
await admin.end();
