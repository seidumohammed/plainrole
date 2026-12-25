import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkFile } from "@/applications/check-file";
import { readApplication } from "@/applications/form";
import { applicationLink, linkCode, readLink } from "@/applications/links";
import { findScan, scanii, standIn } from "@/applications/scan";
import { bucket, findStore } from "@/applications/store";
import { pdf, testVirus, word, zip } from "../files";

afterEach(() => vi.unstubAllEnvs());

const upload = (bytes: Buffer, name = "cv.pdf") =>
  checkFile(new File([new Uint8Array(bytes)], name));

describe("a CV", () => {
  it("is known by what is inside, not by its name", async () => {
    expect(await upload(pdf, "cv.exe")).toMatchObject({
      file: { name: "cv.pdf", type: "application/pdf" },
    });
    expect(await upload(word, "cv.pdf")).toMatchObject({
      file: { name: "cv.docx" },
    });
  });

  it("is refused when it is something else", async () => {
    const macros = zip(
      "[Content_Types].xml",
      "word/document.xml",
      "word/vbaProject.bin",
    );
    for (const bytes of [
      Buffer.from("MZ a program"),
      Buffer.from("<html>"),
      zip("notes.txt"),
      zip("[Content_Types].xml", "xl/workbook.xml"),
      macros,
      word.subarray(0, -30),
      Buffer.concat([word.subarray(0, 60), Buffer.alloc(40, 255)]),
      Buffer.alloc(0),
    ])
      expect(await upload(bytes)).toHaveProperty("problem");
    // A broken list inside a zip must not crash the server.
    const broken = Buffer.from(word);
    broken.writeUInt16LE(65_535, broken.length - 12);
    expect(await upload(broken)).toHaveProperty("problem");
  });

  it("can be up to 5 MB", async () => {
    const big = (extra: number) =>
      Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024 - pdf.length + extra)]);
    expect(await upload(big(0))).toHaveProperty("file");
    expect(await upload(big(1))).toEqual({
      problem: "Choose a file of 5 MB or less.",
    });
    expect(await checkFile(null)).toEqual({ problem: "Choose your CV." });
    expect(await checkFile("text")).toEqual({ problem: "Choose your CV." });
  });

  it("gets a safe name", async () => {
    const name = async (text: string) =>
      ((await upload(pdf, text)) as { file: { name: string } }).file.name;
    expect(await name("../../etc/Ama CV.final.pdf")).toBe("Ama CV.final.pdf");
    expect(await name("C:\\me\\cv\r\nX: y.pdf")).toBe("cv X y.pdf");
    expect(await name("cv\u202Efdp.exe")).toBe("cvfdp.pdf");
    expect(await name(".pdf")).toBe("CV.pdf");
    expect((await name("é".repeat(300))).length).toBe(84);
  });
});

describe("the form", () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [name, value] of Object.entries(values)) data.set(name, value);
    return data;
  };
  const good = { name: "Ama Example", email: "Ama@Example.com" };

  it("tidies what was written", () => {
    expect(
      readApplication(
        form({
          ...good,
          phone: "+44 20 7946 0000",
          question: "Why?",
          answer0: " I like it\r\nvery much ",
        }),
      ),
    ).toEqual({
      values: {
        name: "Ama Example",
        email: "ama@example.com",
        phone: "+44 20 7946 0000",
        answers: [{ question: "Why?", answer: "I like it\nvery much" }],
      },
      errors: {},
    });
  });

  it("names each mistake", () => {
    const { errors } = readApplication(
      form({ email: "a@b", phone: "call me", question: "Why?" }),
    );
    expect(Object.keys(errors)).toEqual(["name", "email", "phone", "answer0"]);
    for (const email of ["", "a b@c.com", "İ@example.com", "a@b..com", "@c.d"])
      expect(readApplication(form({ ...good, email })).errors).toHaveProperty(
        "email",
      );
  });
});

describe("a private link", () => {
  const id = "3f0c8a52-6f39-4c39-9d5b-0c1f2a3b4c5d";

  it("leads back to its own application only", () => {
    const code = linkCode(id);
    expect(applicationLink(id)).toContain(`/application/${code}`);
    expect(readLink(code)).toBe(id);
    const other = id.replace("3f", "4f");
    for (const wrong of [
      id,
      `${id}.`,
      `${other}.${code.split(".")[1]}`,
      `${code}x`,
      `${code}.x`,
      code.slice(0, -1),
      "",
      "../x.y",
    ])
      expect(readLink(wrong)).toBeNull();
  });

  it("stops working when the site's secret changes", () => {
    const code = linkCode(id);
    vi.stubEnv("BETTER_AUTH_SECRET", "another-secret-of-at-least-32-letters");
    expect(readLink(code)).toBeNull();
  });
});

type Asked = { method: string; url: string; headers: Headers; body: Buffer };

/** A pretend service on this computer that remembers what it was asked. */
async function pretend(
  answer: (asked: Asked) => { status: number; body?: string | Buffer },
  work: (address: string, asked: Asked[]) => Promise<void>,
) {
  const all: Asked[] = [];
  const read = async (request: IncomingMessage) => {
    const parts: Buffer[] = [];
    for await (const part of request) parts.push(part);
    return Buffer.concat(parts);
  };
  const server = createServer(async (request, response) => {
    const asked = {
      method: request.method!,
      url: request.url!,
      headers: new Headers(request.headers as Record<string, string>),
      body: await read(request),
    };
    all.push(asked);
    const { status, body } = answer(asked);
    response.writeHead(status).end(body);
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const { port } = server.address() as AddressInfo;
  try {
    await work(`http://127.0.0.1:${port}`, all);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

describe("the bucket", () => {
  const open = (address: string) =>
    bucket({ address, bucket: "cvs", region: "eu", key: "k", secret: "s" });

  it("keeps, returns and removes a file, and signs each request", async () => {
    const kept = new Map<string, Buffer>();
    await pretend(
      ({ method, url, body }) => {
        if (method === "PUT") kept.set(url, body);
        if (method === "DELETE") kept.delete(url);
        const found = kept.get(url);
        return method === "GET" && !found
          ? { status: 404 }
          : { status: method === "DELETE" ? 204 : 200, body: found };
      },
      async (address, asked) => {
        const store = open(address);
        await store.put("one", pdf, "application/pdf");
        expect(await store.get("one")).toEqual(pdf);
        await store.remove("one");
        await store.remove("one");
        expect(await store.get("one")).toBeNull();
        expect(asked[0]).toMatchObject({ method: "PUT", url: "/cvs/one" });
        for (const { headers } of asked) {
          expect(headers.get("authorization")).toMatch(
            /^AWS4-HMAC-SHA256 Credential=k\/.*x-amz-content-sha256/,
          );
          expect(headers.get("x-amz-content-sha256")).toMatch(/^[0-9a-f]{64}$/);
        }
      },
    );
  });

  it("says so when storage refuses", async () => {
    await pretend(
      () => ({ status: 403, body: "secret details" }),
      async (address) => {
        const store = open(address);
        await expect(store.put("one", pdf, "x")).rejects.toThrow(
          "Storage answered 403 to PUT",
        );
        await expect(store.get("one")).rejects.toThrow("403");
        await expect(store.remove("one")).rejects.toThrow("403");
      },
    );
  });
});

describe("the scanner", () => {
  const ask = async (status: number, body: unknown) => {
    let result: string | undefined;
    await pretend(
      () => ({ status, body: JSON.stringify(body) }),
      async (address, asked) => {
        try {
          result = await scanii(address, "key", "secret")(pdf);
        } finally {
          expect(asked[0]!.url).toBe("/v2.2/files");
          expect(asked[0]!.headers.get("authorization")).toBe(
            `Basic ${Buffer.from("key:secret").toString("base64")}`,
          );
          expect(asked[0]!.body.includes(pdf)).toBe(true);
        }
      },
    );
    return result;
  };

  it("believes only a clear answer", async () => {
    expect(await ask(201, { findings: [] })).toBe("clean");
    expect(await ask(201, { findings: ["bad"] })).toBe("harmful");
    await expect(ask(201, {})).rejects.toThrow("without a result");
    await expect(ask(201, { findings: [], error: "x" })).rejects.toThrow();
    await expect(ask(200, { findings: [] })).rejects.toThrow("200");
    await expect(ask(429, {})).rejects.toThrow("429");
  });

  it("has a stand-in that finds the test virus", async () => {
    expect(await standIn(testVirus)).toBe("harmful");
    expect(await standIn(pdf)).toBe("clean");
  });

  it("and storage must be real on a live site", () => {
    vi.stubEnv("SCANNER", "stand-in");
    vi.stubEnv("FILES_FOLDER", ".files");
    vi.stubEnv("SITE_URL", "http://localhost:5690");
    expect(findScan()).not.toBeNull();
    expect(findStore()).not.toBeNull();
    vi.stubEnv("SITE_URL", "https://plainrole.example");
    expect(findScan()).toBeNull();
    expect(findStore()).toBeNull();
  });
});
