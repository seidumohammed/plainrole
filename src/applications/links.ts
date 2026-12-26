/** The private link of an application. */
import { siteUrl } from "@/lib/settings";
import { signedLinks } from "@/lib/signed-links";

const links = signedLinks("plainrole application");

export const linkCode = links.code;
export const readLink = links.read;

export const applicationLink = (id: string) =>
  `${siteUrl()}/application/${linkCode(id)}`;
