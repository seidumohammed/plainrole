import { areaIsOpen, getAuth } from "@/company/auth";

const answer = (request: Request) =>
  areaIsOpen()
    ? getAuth().handler(request)
    : new Response("Not found", { status: 404 });

export { answer as GET, answer as POST };
