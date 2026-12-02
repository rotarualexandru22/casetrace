// An error with an HTTP status and a stable machine-readable code for the client.
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }

  static badRequest(message: string, code = "bad_request") {
    return new HttpError(400, code, message);
  }

  static unauthorized(message = "Authentication required.", code = "unauthenticated") {
    return new HttpError(401, code, message);
  }

  static forbidden(message = "You do not have permission to do this.") {
    return new HttpError(403, "forbidden", message);
  }

  static notFound(message = "Not found.") {
    return new HttpError(404, "not_found", message);
  }
}
