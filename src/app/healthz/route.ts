/**
 * Says only that the server is running. It leaves the database alone, because
 * regular checks would stop the free database from ever sleeping.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response("ok");
}
