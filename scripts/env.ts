import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

export function setting(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is not set. Copy .env.example to .env first.`);
    process.exit(1);
  }
  return value;
}
