import { resolve } from "node:path";

// Starts the finished build on this computer, the way the live server does.
process.env.HOSTNAME = "localhost";
process.env.PORT ??= "5690";
// The server changes to its own folder, so give the whole path.
for (const name of ["MAIL_FOLDER", "FILES_FOLDER"])
  if (process.env[name]) process.env[name] = resolve(process.env[name]);
await import("../.next/standalone/server.js");
