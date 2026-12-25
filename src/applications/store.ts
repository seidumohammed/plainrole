/** Where CVs are kept: a private bucket, or a folder on this computer. */
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AwsClient } from "aws4fetch";
import { siteIsLive } from "@/lib/settings";

export type Store = {
  put: (id: string, bytes: Buffer, type: string) => Promise<void>;
  /** Null when there is no such file. */
  get: (id: string) => Promise<Buffer | null>;
  /** A file that is already gone counts as removed. */
  remove: (id: string) => Promise<void>;
};

const SLOWEST = 30_000;

/** Any storage that speaks the S3 language. */
export function bucket(settings: {
  address: string;
  bucket: string;
  region: string;
  key: string;
  secret: string;
}): Store {
  const client = new AwsClient({
    accessKeyId: settings.key,
    secretAccessKey: settings.secret,
    service: "s3",
    region: settings.region,
    retries: 1,
  });
  async function ask(method: string, id: string, body?: Buffer, type?: string) {
    const answer = await client.fetch(
      `${settings.address}/${settings.bucket}/${id}`,
      {
        method,
        body: body && new Uint8Array(body),
        headers: {
          // Signed, so storage refuses a file that was damaged on the way.
          "x-amz-content-sha256": createHash("sha256")
            .update(body ?? "")
            .digest("hex"),
          ...(type && { "Content-Type": type }),
        },
        signal: AbortSignal.timeout(SLOWEST),
        redirect: "error",
      },
    );
    if (answer.ok) return answer;
    await answer.body?.cancel();
    if (answer.status === 404 && method !== "PUT") return null;
    throw new Error(`Storage answered ${answer.status} to ${method}`);
  }
  return {
    put: async (id, bytes, type) => {
      const answer = await ask("PUT", id, bytes, type);
      await answer?.body?.cancel();
    },
    get: async (id) => {
      const answer = await ask("GET", id);
      return answer && Buffer.from(await answer.arrayBuffer());
    },
    remove: async (id) => {
      const answer = await ask("DELETE", id);
      await answer?.body?.cancel();
    },
  };
}

/** For development and tests. The folder is outside the public files. */
export function folder(path: string): Store {
  return {
    put: async (id, bytes) => {
      await mkdir(path, { recursive: true });
      await writeFile(join(path, id), bytes);
    },
    get: (id) =>
      readFile(join(path, id)).catch((error) => {
        if (error.code === "ENOENT") return null;
        throw error;
      }),
    remove: (id) => rm(join(path, id), { force: true }),
  };
}

/** Null when storage is not set up. */
export function findStore(): Store | null {
  const {
    FILES_ADDRESS: address,
    FILES_BUCKET: name,
    FILES_REGION: region,
    FILES_KEY: key,
    FILES_SECRET: secret,
    FILES_FOLDER: path,
  } = process.env;
  if (address && name && region && key && secret)
    return bucket({ address, bucket: name, region, key, secret });
  return path && !siteIsLive() ? folder(path) : null;
}
