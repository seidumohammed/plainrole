/** The private links of a job alert. */
import { siteUrl } from "@/lib/settings";
import { signedLinks } from "@/lib/signed-links";

const links = signedLinks("plainrole alert");

export const alertCode = links.code;
export const readAlertLink = links.read;

export const alertLinks = (id: string) => ({
  page: `${siteUrl()}/alerts/${alertCode(id)}`,
  /** Mail programs post here to unsubscribe in one click. */
  stop: `${siteUrl()}/api/alerts/${alertCode(id)}`,
});
