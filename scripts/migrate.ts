import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connect } from "../src/db/client";
import { setting } from "./env";

const { db, pool } = connect(setting("DATABASE_URL"), 1);
await migrate(db, { migrationsFolder: "drizzle" });
await pool.end();
console.log("The database is up to date");
