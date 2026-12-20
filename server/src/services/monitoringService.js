const dns = require("node:dns/promises");
const http = require("node:http");
const https = require("node:https");
const net = require("node:net");
const MonitoringResult = require("../models/MonitoringResult");
const { resolvePublicAddress } = require("../utils/urlSecurity");

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 64 * 1024;
const MAX_REDIRECTS = 3;
const MAX_CONCURRENT_CHECKS_PER_USER = 2;
const SAFE_METHODS = new Set(["GET", "HEAD"]);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const activeChecksByUser = new Map();
const activeChecksByApi = new Map();

class CheckError extends Error {
  constructor(failureType) {
    super(failureType);
    this.failureType = failureType;
  }
}

function acquireCheckSlot(api) {
  const userId = api.user.toString();
  const apiId = api._id.toString();
  const activeForUser = activeChecksByUser.get(userId) || 0;
  const activeForApi = activeChecksByApi.get(apiId) || 0;

  if (activeForApi >= 1 || activeForUser >= MAX_CONCURRENT_CHECKS_PER_USER) {
    const error = new Error("Manual check concurrency limit reached");
    error.code = "CHECK_LIMIT";
    throw error;
  }

  activeChecksByUser.set(userId, activeForUser + 1);
  activeChecksByApi.set(apiId, activeForApi + 1);

  return () => {
    const remainingForUser = (activeChecksByUser.get(userId) || 1) - 1;
    const remainingForApi = (activeChecksByApi.get(apiId) || 1) - 1;

    if (remainingForUser === 0) activeChecksByUser.delete(userId);
    else activeChecksByUser.set(userId, remainingForUser);

    if (remainingForApi === 0) activeChecksByApi.delete(apiId);
    else activeChecksByApi.set(apiId, remainingForApi);
  };
}

function requestPinned({ url, method, address, family, timeoutMs, maxResponseBytes, onRequest }) {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    let responseBytes = 0;
    let req;

    try {
      req = client.request(
        {
          protocol: url.protocol,
          hostname,
          port: url.port || undefined,
          path: `${url.pathname}${url.search}`,
          method,
          agent: false,
          servername: url.protocol === "https:" && !net.isIP(hostname) ? hostname : undefined,
          lookup: (_requestedHostname, options, callback) => {
            if (options && options.all) {
              callback(null, [{ address, family }]);
            } else {
              callback(null, address, family);
            }
          },
        },
        (response) => {
          response.on("data", (chunk) => {
            responseBytes += chunk.length;
            if (responseBytes > maxResponseBytes) {
              response.destroy(new CheckError("RESPONSE_TOO_LARGE"));
              req.destroy(new CheckError("RESPONSE_TOO_LARGE"));
            }
          });
          response.on("error", (error) => reject(error));
          response.on("end", () => {
            resolve({
              statusCode: response.statusCode || null,
              location: response.headers.location,
            });
          });
        },
      );
    } catch {
      reject(new CheckError("CONNECTION_ERROR"));
      return;
    }

    onRequest(req);
    req.setTimeout(timeoutMs, () => req.destroy(new CheckError("TIMEOUT")));
    req.on("error", reject);
    req.end();
  });
}

function failureFromError(error) {
  if (error instanceof CheckError) return error.failureType;
  if (error && error.code === "DNS_FAILURE") return "DNS_FAILURE";
  if (error && error.code === "UNSAFE_TARGET") return "UNSAFE_TARGET";
  if (
    error &&
    [
      "TIMEOUT",
      "RESPONSE_TOO_LARGE",
      "REDIRECT_LIMIT",
      "UNSUPPORTED_METHOD",
    ].includes(error.failureType)
  ) {
    return error.failureType;
  }
  return "CONNECTION_ERROR";
}

async function performCheck(api, {
  lookup,
  request,
  deadline,
  onRequest,
}) {
  const method = typeof api.method === "string" ? api.method.toUpperCase() : "";
  if (!SAFE_METHODS.has(method)) {
    throw new CheckError("UNSUPPORTED_METHOD");
  }

  let currentUrl = api.url;
  let redirectCount = 0;

  while (true) {
    if (Date.now() >= deadline) throw new CheckError("TIMEOUT");

    let resolved;
    try {
      resolved = await resolvePublicAddress(currentUrl, { lookup });
    } catch (error) {
      if (error.code === "DNS_FAILURE") throw error;
      throw new CheckError("UNSAFE_TARGET");
    }

    if (Date.now() >= deadline) throw new CheckError("TIMEOUT");

    const response = await request({
      url: resolved.url,
      method,
      address: resolved.address,
      family: resolved.family,
      timeoutMs: Math.max(1, deadline - Date.now()),
      maxResponseBytes: MAX_RESPONSE_BYTES,
      onRequest,
    });

    if (REDIRECT_STATUSES.has(response.statusCode) && response.location) {
      if (redirectCount >= MAX_REDIRECTS) throw new CheckError("REDIRECT_LIMIT");

      let nextUrl;
      try {
        nextUrl = new URL(response.location, resolved.url);
      } catch {
        throw new CheckError("UNSAFE_TARGET");
      }

      if (resolved.url.protocol === "https:" && nextUrl.protocol !== "https:") {
        throw new CheckError("UNSAFE_TARGET");
      }

      currentUrl = nextUrl.toString();
      redirectCount += 1;
      continue;
    }

    return {
      httpStatusCode: response.statusCode,
      failureType:
        response.statusCode >= 200 && response.statusCode < 300 ? null : "HTTP_ERROR",
    };
  }
}

async function checkApi(api, options = {}) {
  const releaseCheckSlot = acquireCheckSlot(api);

  try {
    const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
    const startedAt = process.hrtime.bigint();
    const checkedAt = new Date();
    const deadline = Date.now() + timeoutMs;
    let activeRequest;
    let timedOut = false;
    const lookup = options.lookup || dns.lookup;
    const request = options.request || requestPinned;

    const checkPromise = performCheck(api, {
      lookup,
      request,
      deadline,
      onRequest: (req) => {
        activeRequest = req;
        if (timedOut) req.destroy(new CheckError("TIMEOUT"));
      },
    }).catch((error) => ({ failureType: failureFromError(error) }));

    let timer;
    const timeoutPromise = new Promise((resolve) => {
      timer = setTimeout(() => {
        timedOut = true;
        if (activeRequest) activeRequest.destroy(new CheckError("TIMEOUT"));
        resolve({ failureType: "TIMEOUT" });
      }, timeoutMs);
    });

    const outcome = await Promise.race([checkPromise, timeoutPromise]);
    clearTimeout(timer);
    const responseTimeMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    return await MonitoringResult.create({
      api: api._id,
      user: api.user,
      status: outcome.failureType ? "DOWN" : "UP",
      httpStatusCode: outcome.httpStatusCode || null,
      responseTimeMs,
      checkedAt,
      failureType: outcome.failureType,
    });
  } finally {
    releaseCheckSlot();
  }
}

module.exports = {
  MAX_CONCURRENT_CHECKS_PER_USER,
  MAX_REDIRECTS,
  MAX_RESPONSE_BYTES,
  REQUEST_TIMEOUT_MS,
  checkApi,
  requestPinned,
};
