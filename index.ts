/**
 * Vercel Express entrypoint (repo root).
 * Must import `express` and default-export the app for @vercel/express detection.
 */
import express from "express";
import app from "./apps/api/src/app";

export { express };
export default app;
