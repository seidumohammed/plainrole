import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmMessage, invitationMessage } from "@/email/messages";
import { waitAfter } from "@/email/outbox";
import { seal, unseal } from "@/email/seal";
import { chooseSend, resend } from "@/email/send";

afterEach(() => vi.unstubAllEnvs());

describe("the lock on a waiting email", () => {
  it("opens with the same id and secret only", () => {
    const locked = seal("one", "a private link");
    expect(locked).not.toContain("private");
    expect(unseal("one", locked)).toBe("a private link");
    expect(seal("one", "a private link")).not.toBe(locked);
    expect(() => unseal("two", locked)).toThrow();
    const changed = Buffer.from(locked, "base64");
    changed[changed.length - 1]! ^= 1;
    expect(() => unseal("one", changed.toString("base64"))).toThrow();
    vi.stubEnv("BETTER_AUTH_SECRET", "another-secret-of-more-than-32-letters");
    expect(() => unseal("one", locked)).toThrow();
  });
});

describe("the words", () => {
  it("cannot be used to add code or lines", () => {
    const name = 'A <img src=x onerror="1">\r\nBcc: all@example.com & Co';
    const { subject, html } = invitationMessage(name, "Owner", "https://a/b");
    expect(subject).not.toMatch(/[\r\n]/);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;1&quot;&gt;");
  });

  it("carry the link as text and as a button", () => {
    const { text, html } = confirmMessage("https://a/confirm?token=1&invite=2");
    expect(text).toContain("https://a/confirm?token=1&invite=2");
    expect(html).toContain('href="https://a/confirm?token=1&amp;invite=2"');
  });
});

it("waits longer after each failed try", () => {
  expect([1, 2, 3, 4, 5, 9].map(waitAfter)).toEqual([
    30, 120, 480, 1920, 3600, 3600,
  ]);
});

describe("the mail provider", () => {
  const message = { subject: "Hello", text: "Hi", html: "<p>Hi</p>" };
  let server: Server | undefined;
  afterEach(() => server?.close());

  /** A pretend provider on this computer that gives one answer. */
  async function provider(status: number, headers = {}) {
    const asked: { request: IncomingMessage; body: string }[] = [];
    server = createServer(async (request, response) => {
      let body = "";
      for await (const part of request) body += part;
      asked.push({ request, body });
      response.writeHead(status, headers).end("{}");
    });
    await new Promise<void>((ready) =>
      server!.listen(0, "127.0.0.1", () => ready()),
    );
    const { port } = server.address() as AddressInfo;
    const send = resend(
      "key",
      "Us <us@example.com>",
      `http://127.0.0.1:${port}`,
    );
    return { asked, result: await send("id-1", "to@example.com", message) };
  }

  it("gets the email, with an id that stays the same on every try", async () => {
    const { asked, result } = await provider(200);
    expect(result).toEqual({ done: true });
    const [{ request, body }] = asked as [(typeof asked)[0]];
    expect(request.headers).toMatchObject({
      authorization: "Bearer key",
      "idempotency-key": "id-1",
    });
    expect(JSON.parse(body)).toEqual({
      from: "Us <us@example.com>",
      to: ["to@example.com"],
      ...message,
    });
  });

  it.each([
    [401, true],
    [403, true],
    [409, true],
    [429, true],
    [500, true],
    [400, false],
    [422, false],
  ])("answering %i means try again: %s", async (status, again) => {
    expect((await provider(status)).result).toMatchObject({
      done: false,
      again,
    });
  });

  it("can ask for a longer wait", async () => {
    const { result } = await provider(429, { "retry-after": "90" });
    expect(result).toMatchObject({ waitSeconds: 90 });
  });

  it("may not answer at all", async () => {
    const send = resend("key", "us@example.com", "http://127.0.0.1:1");
    expect(await send("id", "to@example.com", message)).toMatchObject({
      done: false,
      again: true,
    });
  });
});

describe("a live site", () => {
  it("never writes private emails to a folder", () => {
    vi.stubEnv("SITE_URL", "https://plainrole.example");
    vi.stubEnv("MAIL_FOLDER", ".mail");
    vi.stubEnv("RESEND_API_KEY", "");
    expect(() => chooseSend()).toThrow("Email is not set up");
    vi.stubEnv("RESEND_API_KEY", "key");
    vi.stubEnv("EMAIL_FROM", "us@example.com");
    expect(chooseSend()).toBeTypeOf("function");
  });

  it("refuses the secret from this project", () => {
    vi.stubEnv("SITE_URL", "https://plainrole.example");
    vi.stubEnv("BETTER_AUTH_SECRET", "only-for-".padEnd(40, "x"));
    expect(() => seal("one", "text")).toThrow("BETTER_AUTH_SECRET");
  });
});
