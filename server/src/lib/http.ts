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

export function parseBody<T>(input: unknown, parse: (value: unknown) => T): T {
  try {
    return parse(input);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : "Invalid request");
  }
}
