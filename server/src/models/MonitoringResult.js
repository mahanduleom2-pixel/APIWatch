const mongoose = require("mongoose");

const FAILURE_TYPES = [
  "UNSUPPORTED_METHOD",
  "DNS_FAILURE",
  "UNSAFE_TARGET",
  "TIMEOUT",
  "CONNECTION_ERROR",
  "RESPONSE_TOO_LARGE",
  "REDIRECT_LIMIT",
  "HTTP_ERROR",
];

const monitoringResultSchema = new mongoose.Schema(
  {
    api: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MonitoredApi",
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["UP", "DOWN"],
      required: true,
    },
    httpStatusCode: {
      type: Number,
      min: 100,
      max: 599,
      default: null,
    },
    responseTimeMs: {
      type: Number,
      min: 0,
      required: true,
    },
    checkedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    failureType: {
      type: String,
      enum: [...FAILURE_TYPES, null],
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

monitoringResultSchema.index({ api: 1, checkedAt: -1 });
monitoringResultSchema.index({ user: 1, checkedAt: -1 });

module.exports = mongoose.model("MonitoringResult", monitoringResultSchema);
