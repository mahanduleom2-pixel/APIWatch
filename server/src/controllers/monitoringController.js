const mongoose = require("mongoose");
const MonitoredApi = require("../models/MonitoredApi");
const monitoringService = require("../services/monitoringService");

function serializeResult(result) {
  return {
    id: result.id,
    api: result.api.toString(),
    status: result.status,
    httpStatusCode: result.httpStatusCode,
    responseTimeMs: result.responseTimeMs,
    checkedAt: result.checkedAt,
    failureType: result.failureType,
  };
}

async function checkApi(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: "API not found" });
  }

  try {
    const api = await MonitoredApi.findOne({
      _id: req.params.id,
      user: req.userId,
    });

    if (!api) {
      return res.status(404).json({ success: false, message: "API not found" });
    }

    const result = await monitoringService.checkApi(api);
    return res.status(200).json({
      success: true,
      data: serializeResult(result),
    });
  } catch (error) {
    if (error.code === "CHECK_LIMIT") {
      return res.status(429).json({
        success: false,
        message: "A manual check is already running or the per-user limit was reached",
      });
    }
    return next(error);
  }
}

module.exports = { checkApi };
