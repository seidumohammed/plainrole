/**
 * Makes the ADMINS setting for one administrator. Run it in your own terminal:
 * npm run admin:create
 *
 * It saves nothing and sends nothing. It shows a key for an authenticator app
 * and the line to paste into the settings of the server.
 */
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { makeAdmin } from "../src/admin/admins";
import { findStep, newSecret } from "../src/admin/code";

if (!process.stdin.isTTY) {
  console.error("Run this in a terminal, so that nobody else has the password");
  process.exit(1);
}

let silent = false;
const screen = new Writable({
  write(part, _, done) {
    if (!silent) process.stdout.write(part);
    done();
  },
});
const input = createInterface({
  input: process.stdin,
  output: screen,
  terminal: true,
});
const ask = async (question: string, secret = false) => {
  if (!secret) return (await input.question(question)).trim();
  // Typed letters are not shown, so the question is written first.
  process.stdout.write(question);
  silent = true;
  const answer = await input.question("");
  silent = false;
  process.stdout.write("\n");
  return answer.trim();
};

let name = "";
while (!/^[\p{L}\d][\p{L}\d .'-]{0,49}$/u.test(name))
  name = await ask("Your name, as it will appear in the log: ");

let password = "";
for (;;) {
  password = await ask("A new password of 14 characters or more: ", true);
  if (password.length < 14) console.log("That is too short.");
  else if (password !== (await ask("The same password again: ", true)))
    console.log("Those two are different.");
  else break;
}

const secret = newSecret();
console.log(`
In an authenticator app, choose to add an account by typing a key:
  Account: Plainrole
  Key:     ${secret.match(/.{4}/g)!.join(" ")}
  Type:    based on time
`);
while (!findStep(secret, await ask("The code the app shows now: "), new Date()))
  console.log("That code does not match. Check the key and the clock.");
input.close();

console.log(`
It works. In the settings of the server, add ADMINS with this value. For a
second administrator, put a comma after the first and add theirs.

${await makeAdmin(name, password, secret)}

Then clear this window. The line is not your password, but keep it private.`);
