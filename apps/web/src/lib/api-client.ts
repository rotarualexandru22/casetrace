import { errorResponseSchema } from "@casetrace/shared";
import { z } from "zod";

const fieldErrorsSchema = z.record(z.string(), z.array(z.string()));

export const SESSION_ENDED_EVENT = "ct:session-ended";
// Waits between repeats while another tab's new cookies are still on their way.
const PARALLEL_REFRESH_WAITS_MS = [600, 1500, 3000];

// Messages per field from a validation error, e.g. { minDeposits: ["Too small"] }.
export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  constructor(
    // 0 when no response arrived at all.
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors: FieldErrors = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(path, { credentials: "same-origin", ...init });
  } catch {
    throw new ApiError(0, "network", "The server could not be reached. Check your connection.");
  }
}

// Reads the API's error body; gateway pages from a sleeping server have none.
async function toError(response: Response): Promise<ApiError> {
  const body = errorResponseSchema.safeParse(await response.json().catch(() => null));
  if (body.success) {
    const details = fieldErrorsSchema.safeParse(body.data.error.details);
    const { code, message } = body.data.error;
    return new ApiError(response.status, code, message, details.success ? details.data : {});
  }
  return new ApiError(response.status, "unavailable", "The server is not available right now.");
}

// "parallel": another tab is rotating the same session right now.
type RefreshOutcome = "renewed" | "parallel" | "ended";

let refreshing: Promise<RefreshOutcome> | undefined;

async function rotateSession(): Promise<RefreshOutcome> {
  const response = await send("/api/auth/refresh", { method: "POST" });
  if (response.ok) return "renewed";
  if (response.status === 409) return "parallel";
  if (response.status === 401) return "ended";
  throw await toError(response);
}

// One refresh at a time: requests that expire together share it.
function refreshSession(): Promise<RefreshOutcome> {
  refreshing ??= rotateSession().finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT";
  body?: unknown;
}

// Repeats a refused request after a refresh. Refreshing again here could look like token reuse.
async function replay(path: string, init: RequestInit, refused: Response): Promise<Response> {
  const outcome = await refreshSession();
  if (outcome === "ended") return refused;
  if (outcome === "renewed") return send(path, init);
  let response = refused;
  for (const wait of PARALLEL_REFRESH_WAITS_MS) {
    await new Promise((done) => setTimeout(done, wait));
    response = await send(path, init);
    if (response.status !== 401) break;
  }
  return response;
}

// Calls the API, renews an expired session once, and validates the response shape.
export async function apiRequest<T>(
  path: string,
  schema: z.ZodType<T> | null,
  { method = "GET", body }: RequestOptions = {},
): Promise<T> {
  const init: RequestInit = {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  let response = await send(path, init);

  // An expired access cookie is simply absent, so any 401 is worth one refresh.
  const isCredentialCall = path === "/api/auth/login" || path === "/api/auth/logout";
  if (response.status === 401 && !isCredentialCall) {
    response = await replay(path, init, response);
    if (response.status === 401) globalThis.dispatchEvent?.(new Event(SESSION_ENDED_EVENT));
  }

  if (!response.ok) throw await toError(response);
  if (!schema) return undefined as T;
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new ApiError(response.status, "invalid_response", "The server sent an unexpected reply.");
  }
  return parsed.data;
}
