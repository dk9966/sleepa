export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function requestClientIp(headers: { get: (name: string) => string | null | undefined }) {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "";
  }
  return headers.get("x-real-ip")?.trim() || headers.get("cf-connecting-ip")?.trim() || "";
}

export function parseBody<T>(input: unknown, parse: (value: unknown) => T): T {
  try {
    return parse(input);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : "Invalid request");
  }
}
