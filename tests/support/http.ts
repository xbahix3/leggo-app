/** Helpers to call App Router route handlers directly. */
type Handler<P> = (request: Request, ctx: { params: Promise<P> }) => Promise<Response>;

const BASE = "http://test.local";

export async function call<P = Record<string, never>>(
  handler: Handler<P> | ((request: Request) => Promise<Response>),
  {
    path = "/",
    method = "GET",
    params,
    body,
    rawBody,
    contentType = "application/json",
  }: { path?: string; method?: string; params?: P; body?: unknown; rawBody?: string; contentType?: string } = {},
) {
  const init: RequestInit = { method };
  if (body !== undefined || rawBody !== undefined) {
    init.body = rawBody ?? JSON.stringify(body);
    init.headers = { "content-type": contentType };
  }
  const request = new Request(`${BASE}${path}`, init);
  const response = await (handler as Handler<P>)(request, { params: Promise.resolve((params ?? {}) as P) });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, headers: response.headers, json: json as any };
}
