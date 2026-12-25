import { getAuth } from "@/company/auth";
import { areaIsOpen } from "@/lib/settings";

const answer = (request: Request) =>
  areaIsOpen()
    ? getAuth().handler(request)
    : new Response("Not found", { status: 404 });

export { answer as GET, answer as POST };
