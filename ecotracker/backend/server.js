// server.js – EcoTracker Express API
// ─────────────────────────────────────────────────────────────
require("dotenv").config();

const express  = require("express");
const cors     = require("cors");

const app = express();

// ── CORS ─────────────────────────────────────────────────────
app.use(cors({
  origin: [
    process.env.FRONTEND_URL || "http://localhost:5173",
    "http://localhost:3000",
    "http://localhost:5173",
  ],
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
}));

// ── Body parsing ─────────────────────────────────────────────
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// ── Request logger (development) ─────────────────────────────
if (process.env.NODE_ENV !== "production") {
  app.use((req, _res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
  });
}

// ── Routes ───────────────────────────────────────────────────
const authRouter    = require("./routes/auth");
const userRouter    = require("./routes/user");
const entriesRouter = require("./routes/entries");
const { goalRouter, nlogRouter } = require("./routes/goal");

app.use("/api/auth",    authRouter);
app.use("/api/user",    userRouter);
app.use("/api/entries", entriesRouter);
app.use("/api/goal",    goalRouter);
app.use("/api/nlog",    nlogRouter);

// ── Health check ─────────────────────────────────────────────
app.get("/api/health", (_req, res) => res.json({ status: "ok", ts: new Date() }));

// ── 404 fallback ─────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: "Route not found" }));

// ── Global error handler ─────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

// ── Start server ─────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || "3001");
app.listen(PORT, () => {
  console.log(`🌿 EcoTracker API running on http://localhost:${PORT}/api`);
});
