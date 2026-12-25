/** The name of the database rule that refused a change, if one did. */
export function refusedRule(error: unknown): string | undefined {
  const cause = error instanceof Error ? (error.cause ?? error) : undefined;
  return (cause as { constraint?: string } | undefined)?.constraint;
}

/** Ids come from addresses and forms, so they can be anything. */
export const isId = (text: string) =>
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text);
