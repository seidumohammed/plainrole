import { resolve } from "node:path";

// Starts the finished build on this computer, the way the live server does.
process.env.HOSTNAME = "localhost";
process.env.PORT ??= "5690";
// The server changes to its own folder, so give the whole path.
if (process.env.MAIL_FOLDER)
  process.env.MAIL_FOLDER = resolve(process.env.MAIL_FOLDER);
await import("../.next/standalone/server.js");
