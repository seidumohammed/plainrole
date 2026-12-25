// Starts the finished build on this computer, the way the live server does.
process.env.HOSTNAME = "localhost";
process.env.PORT ??= "5690";
await import("../.next/standalone/server.js");
