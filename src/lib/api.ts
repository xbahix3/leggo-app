import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "UNPROCESSABLE"
  | "BAD_JSON"
  | "INTERNAL_ERROR";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly issues?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const notFound = (what: string) => new ApiError(404, "NOT_FOUND", `${what} not found`);
export const unprocessable = (message: string) => new ApiError(422, "UNPROCESSABLE", message);

export function json<T>(data: T, init?: number | ResponseInit): NextResponse {
  const options = typeof init === "number" ? { status: init } : init;
  return NextResponse.json(data, {
    ...options,
    headers: { "Cache-Control": "no-store", ...(options?.headers ?? {}) },
  });
}

export function parse<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      result.error.issues[0]?.message ?? "Invalid input",
      result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  return result.data;
}

export async function readJson(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) {
    throw new ApiError(400, "BAD_JSON", "Expected an application/json body");
  }
  const text = await request.text();
  if (text.length > 64 * 1024) throw new ApiError(400, "BAD_JSON", "Body too large");
  try {
    return text.length === 0 ? {} : JSON.parse(text);
  } catch {
    throw new ApiError(400, "BAD_JSON", "Malformed JSON body");
  }
}

export function queryObject(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams.entries());
}

/** Wrap a route handler so every failure becomes a consistent JSON error. */
export function handler<A extends unknown[]>(
  fn: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof ApiError) {
        return json(
          { error: { code: err.code, message: err.message, ...(err.issues ? { issues: err.issues } : {}) } },
          err.status,
        );
      }
      if (err instanceof ZodError) {
        return json({ error: { code: "VALIDATION_ERROR", message: "Invalid input" } }, 400);
      }
      console.error("[api] unexpected error", err);
      return json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong" } }, 500);
    }
  };
}
