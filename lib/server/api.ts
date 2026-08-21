export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export function jsonResponse(
  body: unknown,
  init: number | ResponseInit = 200,
) {
  const options = typeof init === "number" ? { status: init } : init;
  const headers = new Headers(options.headers);

  for (const [name, value] of Object.entries(RESPONSE_HEADERS)) {
    if (!headers.has(name)) {
      headers.set(name, value);
    }
  }

  return Response.json(body, { ...options, headers });
}

export async function readJsonObject(
  request: Request,
  maxBytes = 16_384,
): Promise<Record<string, unknown>> {
  const contentType = request.headers.get("content-type");
  if (contentType && !contentType.toLowerCase().includes("application/json")) {
    throw new ApiError(415, "Send this request as JSON.");
  }

  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new ApiError(413, "Request body is too large.");
  }

  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > maxBytes) {
    throw new ApiError(413, "Request body is too large.");
  }

  let value: unknown;
  try {
    value = JSON.parse(rawBody);
  } catch {
    throw new ApiError(400, "Request body must be valid JSON.");
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ApiError(400, "Request body must be a JSON object.");
  }

  return value as Record<string, unknown>;
}

export function routeError(error: unknown, context: string) {
  if (error instanceof ApiError) {
    return jsonResponse({ error: error.message }, error.status);
  }

  const message = error instanceof Error ? error.message : String(error);
  console.error(`[Lunch Stars] ${context}: ${message}`);
  return jsonResponse({ error: "Something went wrong. Please try again." }, 500);
}
