import { DrizzleQueryError } from "drizzle-orm";

/**
 * A failed query normally repeats every value it was given, such as a name or
 * an email address. Those must never reach a log.
 */
export function withoutDetails(error: unknown): unknown {
  if (!(error instanceof DrizzleQueryError)) return error;
  const cause = error.cause as { code?: string; constraint?: string };
  return new Error(
    ["A database query failed", cause?.code, cause?.constraint]
      .filter(Boolean)
      .join(", "),
  );
}

/** For work with personal details. The name of a refused rule is kept. */
export async function discreetly<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    throw withoutDetails(error);
  }
}
