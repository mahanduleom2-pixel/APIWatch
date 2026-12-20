const mongoose = require("mongoose");
const MonitoredApi = require("../models/MonitoredApi");
const MonitoringResult = require("../models/MonitoringResult");

async function getSummary(req, res, next) {
  try {
    const userId = new mongoose.Types.ObjectId(req.userId);
    const [apis, windowStats, latestResults] = await Promise.all([
      MonitoredApi.find({ user: userId }).sort({ createdAt: -1 }).lean(),
      MonitoringResult.aggregate([
        {
          $match: {
            user: userId,
            checkedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          },
        },
        {
          $group: {
            _id: null,
            totalChecks: { $sum: 1 },
            upChecks: {
              $sum: { $cond: [{ $eq: ["$status", "UP"] }, 1, 0] },
            },
            averageResponseTimeMs: {
              $avg: {
                $cond: [
                  { $eq: ["$status", "UP"] },
                  "$responseTimeMs",
                  null,
                ],
              },
            },
          },
        },
      ]),
      MonitoringResult.aggregate([
        { $match: { user: userId } },
        { $sort: { checkedAt: -1, _id: -1 } },
        {
          $group: {
            _id: "$api",
            latest: { $first: "$$ROOT" },
          },
        },
        {
          $project: {
            _id: 1,
            status: "$latest.status",
            httpStatusCode: "$latest.httpStatusCode",
            responseTimeMs: "$latest.responseTimeMs",
            checkedAt: "$latest.checkedAt",
            failureType: "$latest.failureType",
          },
        },
      ]),
    ]);

    const latestByApi = new Map(latestResults.map((result) => [result._id.toString(), result]));
    const latestApis = apis.map((api) => {
      const latest = latestByApi.get(api._id.toString());
      return {
        id: api._id.toString(),
        name: api.name,
        url: api.url,
        method: api.method,
        isActive: api.isActive !== false,
        status: latest ? latest.status : "UNKNOWN",
        httpStatusCode: latest ? latest.httpStatusCode : null,
        responseTimeMs: latest ? latest.responseTimeMs : null,
        lastCheckedAt: latest ? latest.checkedAt : null,
        failureType: latest ? latest.failureType : null,
      };
    });

    const stats = windowStats.length
      ? windowStats[0]
      : { totalChecks: 0, upChecks: 0, averageResponseTimeMs: null };
    const counts = latestApis.reduce(
      (accumulator, api) => {
        if (api.status === "UP") accumulator.upApis += 1;
        else if (api.status === "DOWN") accumulator.downApis += 1;
        else accumulator.unknownApis += 1;
        if (api.isActive) accumulator.activeApis += 1;
        else accumulator.pausedApis += 1;
        return accumulator;
      },
      { upApis: 0, downApis: 0, unknownApis: 0, activeApis: 0, pausedApis: 0 },
    );

    return res.status(200).json({
      success: true,
      data: {
        totalApis: apis.length,
        ...counts,
        avgResponseTimeMs: stats.averageResponseTimeMs,
        uptimePercent:
          stats.totalChecks === 0
            ? null
            : Number(((stats.upChecks / stats.totalChecks) * 100).toFixed(2)),
        latestApis,
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getSummary };
