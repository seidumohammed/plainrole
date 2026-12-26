/**
 * Private links. Each is worked out from an id and the site's secret, so any
 * email can include it and none of them is stored. A stolen copy of the
 * database does not contain a single link.
 */
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { isId } from "@/company/errors";
import { siteSecret } from "@/lib/settings";

/** `purpose` keeps a link for one thing from opening another. */
export function signedLinks(purpose: string) {
  function sign(id: string) {
    const key = hkdfSync("sha256", siteSecret(), "", purpose, 32);
    return createHmac("sha256", Buffer.from(key))
      .update(id)
      .digest("base64url");
  }
  return {
    code: (id: string) => `${id}.${sign(id)}`,
    /** The id inside a link, or null when we did not make the link. */
    read(code: string): string | null {
      const [id = "", given = "", ...rest] = code.split(".");
      if (!isId(id) || rest.length > 0) return null;
      const right = Buffer.from(sign(id));
      const found = Buffer.from(given);
      return found.length === right.length && timingSafeEqual(found, right)
        ? id
        : null;
    },
  };
}
