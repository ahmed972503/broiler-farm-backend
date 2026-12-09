/**
 * Vercel Express entrypoint.
 * Lazy DB init lives in apps/api/src/app.ts middleware.
 */
import express from "express";
import app from "./apps/api/src/app";

export { express };
export default app;
