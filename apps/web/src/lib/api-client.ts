import { errorResponseSchema } from "@casetrace/shared";
import type { z } from "zod";

export const SESSION_ENDED_EVENT = "ct:session-ended";
// Another tab is rotating the session; its new cookies arrive within this time.
const PARALLEL_REFRESH_WAIT_MS = 600;

export class ApiError extends Error {
  constructor(
    // 0 when no response arrived at all.
    readonly status: number,
    readonly code: string,
    message: string,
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
    return new ApiError(response.status, body.data.error.code, body.data.error.message);
  }
  return new ApiError(response.status, "unavailable", "The server is not available right now.");
}

let refreshing: Promise<boolean> | undefined;

async function rotateSession(): Promise<boolean> {
  const response = await send("/api/auth/refresh", { method: "POST" });
  if (response.ok) return true;
  if (response.status === 409) {
    await new Promise((done) => setTimeout(done, PARALLEL_REFRESH_WAIT_MS));
    return true;
  }
  if (response.status === 401) return false;
  throw await toError(response);
}

// One refresh at a time: requests that expire together share it.
function refreshSession(): Promise<boolean> {
  refreshing ??= rotateSession().finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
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
    if (await refreshSession()) response = await send(path, init);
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
