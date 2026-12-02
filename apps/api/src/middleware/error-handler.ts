import type { ErrorResponse } from "@casetrace/shared";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError, z } from "zod";
import { HttpError } from "../utils/http-error.js";

// Unknown routes return the standard error body.
export const notFoundHandler: RequestHandler = (_req, res) => {
  const body: ErrorResponse = { error: { code: "not_found", message: "Route not found." } };
  res.status(404).json(body);
};

// Turns thrown errors into JSON responses; unexpected errors are logged and hidden from clients.
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let status = 500;
  let body: ErrorResponse = {
    error: { code: "internal_error", message: "Something went wrong." },
  };

  if (err instanceof HttpError) {
    status = err.status;
    body = { error: { code: err.code, message: err.message } };
  } else if (err instanceof ZodError) {
    status = 400;
    body = {
      error: {
        code: "validation_error",
        message: "The request is invalid.",
        details: z.flattenError(err).fieldErrors,
      },
    };
  } else if (isBodyParserError(err)) {
    status = err.status;
    body = { error: { code: "bad_request", message: "The request body could not be read." } };
  } else {
    req.log.error({ err }, "Unhandled error");
  }

  res.status(status).json(body);
};

// express.json() reports malformed or oversized bodies with a 4xx status.
function isBodyParserError(err: unknown): err is { status: number } {
  return (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    "status" in err &&
    typeof err.status === "number" &&
    err.status >= 400 &&
    err.status < 500
  );
}
