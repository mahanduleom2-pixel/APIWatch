const cors = require("cors");
const express = require("express");
const authRoutes = require("./routes/authRoutes");
const apiRoutes = require("./routes/apiRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const monitoringRoutes = require("./routes/monitoringRoutes");

const app = express();
const configuredOrigins =
  process.env.CORS_ORIGINS === undefined
    ? "http://localhost:5173,http://127.0.0.1:5173"
    : process.env.CORS_ORIGINS;
const allowedOrigins = new Set(
  configuredOrigins.split(",").map((origin) => origin.trim()).filter(Boolean),
);

app.use(
  cors({
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.has(origin));
    },
    methods: ["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "APIWatch backend is running",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/apis", apiRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/monitoring", monitoringRoutes);

app.use((req, res, next) => {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.status = 404;
  next(error);
});

app.use((error, req, res, next) => {
  const status = error.status || error.statusCode || 500;

  if (status >= 500) {
    console.error("API request failed", {
      status,
      errorName: error.name || "Error",
    });
  }

  res.status(status).json({
    success: false,
    message: status >= 500 ? "Internal server error" : error.message,
    ...(error.details ? { errors: error.details } : {}),
  });
});

module.exports = app;
