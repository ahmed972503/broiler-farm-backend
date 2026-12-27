import { Request, Response, NextFunction } from "express";

// Clean, user-facing messages for Postgres constraint errors.
// The original error is always logged server-side above; raw
// err.detail / err.message (table, column and constraint names)
// must never reach the client.
const PG_ERROR_MESSAGES: Record<string, { status: number; error: string }> = {
  // unique_violation
  "23505": {
    status: 409,
    error: "Record already exists. / Ye record pehle se mojood hai.",
  },
  // foreign_key_violation
  "23503": {
    status: 409,
    error:
      "This record is linked to another record. Remove that first. / Ye record doosray record se juda hai, pehle wo hatayein.",
  },
  // check_violation
  "23514": {
    status: 400,
    error:
      "Some values are not valid. Please check and try again. / Kuch values theek nahi hain, check karke dobara try karein.",
  },
  // not_null_violation
  "23502": {
    status: 400,
    error:
      "A required field is missing. / Ek zaroori field khaali hai.",
  },
};

export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  console.error("[API Error]:", err);

  // Postgres constraint errors (and legacy Mongo duplicate 11000)
  const pgError =
    err.code === 11000 ? PG_ERROR_MESSAGES["23505"] : PG_ERROR_MESSAGES[err.code];
  if (pgError) {
    res.status(pgError.status).json({
      success: false,
      error: pgError.error,
    });
    return;
  }

  // CastError or invalid format
  if (err.name === "CastError") {
    res.status(400).json({
      success: false,
      error: `Invalid format for field ${err.path}`,
    });
    return;
  }

  // Custom known error status. Client errors (4xx) carry messages
  // written for the user; server errors (5xx) must not leak raw
  // internal/DB messages, so they get a generic message.
  const statusCode =
    err.statusCode ||
    (err.status >= 400 && err.status < 600 ? err.status : 500);
  res.status(statusCode).json({
    success: false,
    error:
      statusCode < 500
        ? err.message || "Request could not be completed."
        : "Internal server error. / Server par masla aa gaya, dobara try karein.",
  });
}
