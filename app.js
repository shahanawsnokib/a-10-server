import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { createBetterAuth } from "./config/better-auth.js";
import usersRouter from "./routes/users.js";
import cropsRouter from "./routes/crops.js";
import batchesRouter from "./routes/batches.js";
import ordersRouter from "./routes/orders.js";
import paymentsRouter from "./routes/payments.js";
import dashboardRouter from "./routes/dashboard.js";

// Create the Express application separately from index.js. This lets us test
// routes without starting a real server and keeps index.js easy to read.
export function createApp(db, mongoClient) {
  const app = express();
  app.disable("x-powered-by");
  app.locals.db = db;
  app.locals.mongoClient = mongoClient;
  app.locals.auth = createBetterAuth(db, mongoClient);

  // CORS allows the Next.js frontend to call this API from its own origin.
  // Access to private data is still controlled by authentication middleware.
  app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:3000", credentials: true }));
  if (app.locals.auth) app.all("/api/auth/*splat", toNodeHandler(app.locals.auth));
  app.use(express.json({ limit: "100kb" }));
  // SSLCommerz sends callback notifications as URL-encoded form data.
  app.use(express.urlencoded({ extended: false, limit: "100kb" }));
  app.use((req, res, next) => {
    req.body = req.body || {};
    next();
  });

  app.get("/", (req, res) => res.json({ message: "Welcome to the KrishiHaat API" }));
  app.get("/api/health", async (req, res) => {
    await db.command({ ping: 1 });
    res.json({ status: "ok", database: "connected" });
  });

  // Each Router handles one feature, keeping this file small and readable.
  app.use("/api/users", usersRouter);
  app.use("/api/crops", cropsRouter);
  app.use("/api/batches", batchesRouter);
  app.use("/api/orders", ordersRouter);
  app.use("/api/payments", paymentsRouter);
  app.use("/api/dashboard", dashboardRouter);

  app.use((req, res) => res.status(404).json({ message: "API route not found." }));

  // Express 5 sends rejected async route promises here. Return a readable
  // message, but never expose stack traces, tokens or database credentials.
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === 11000) return res.status(409).json({ message: "This record already exists." });
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
    if (status >= 500) console.error("API request failed:", error.name || "Error");
    const message = error.type === "entity.parse.failed" ? "Invalid request body." : status === 500 ? "Something went wrong on the server." : error.message;
    res.status(status).json({ message });
  });

  return app;
}
