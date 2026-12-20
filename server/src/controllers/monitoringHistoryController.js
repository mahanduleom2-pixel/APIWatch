const mongoose = require("mongoose");
const MonitoringResult = require("../models/MonitoringResult");

const MAX_LIMIT = 100;
const MAX_PAGE = 101;
const STATUSES = new Set(["UP", "DOWN"]);

function parseInteger(value, defaultValue, maximum) {
  if (value === undefined) return defaultValue;
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return parsed >= 1 && parsed <= maximum ? parsed : null;
}

async function getHistory(req, res, next) {
  const limit = parseInteger(req.query.limit, 100, MAX_LIMIT);
  const page = parseInteger(req.query.page, 1, MAX_PAGE);

  if (limit === null || page === null) {
    return res.status(400).json({
      success: false,
      message: `limit must be 1-${MAX_LIMIT} and page must be 1-${MAX_PAGE}`,
    });
  }

  const filter = { user: req.userId };
  if (req.query.apiId !== undefined) {
    if (!mongoose.isValidObjectId(req.query.apiId)) {
      return res.status(400).json({ success: false, message: "apiId is invalid" });
    }
    filter.api = req.query.apiId;
  }
  if (req.query.status !== undefined) {
    const status = req.query.status.toUpperCase();
    if (!STATUSES.has(status)) {
      return res.status(400).json({ success: false, message: "status must be UP or DOWN" });
    }
    filter.status = status;
  }

  try {
    const [results, total] = await Promise.all([
      MonitoringResult.find(filter)
        .sort({ checkedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({ path: "api", match: { user: req.userId }, select: "name" })
        .lean(),
      MonitoringResult.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: results.map((result) => ({
        id: result._id.toString(),
        api: result.api
          ? { id: result.api._id.toString(), name: result.api.name }
          : null,
        status: result.status,
        httpStatusCode: result.httpStatusCode,
        responseTimeMs: result.responseTimeMs,
        checkedAt: result.checkedAt,
        failureType: result.failureType,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getHistory };
