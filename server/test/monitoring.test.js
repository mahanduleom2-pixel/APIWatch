require("dotenv").config();

const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const { after, before, test } = require("node:test");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const app = require("../src/app");
const MonitoredApi = require("../src/models/MonitoredApi");
const MonitoringResult = require("../src/models/MonitoringResult");
const User = require("../src/models/User");
const monitoringService = require("../src/services/monitoringService");
const { createToken } = require("../src/utils/jwt");
const { requestPinned } = require("../src/services/monitoringService");

const testEmails = [];
const apiIds = [];
const userIds = [];
let server;
let baseUrl;
let owner;
let otherUser;
let ownerToken;
let otherToken;
let ownedApi;
let otherApi;
let secondaryApi;
let unsupportedApi;
let safeRedirectCalls = 0;

function newEmail() {
  const email = `apiwatch-monitor-test-${crypto.randomUUID()}@example.test`;
  testEmails.push(email);
  return email;
}

async function request(path, { method = "GET", token } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${path}`, { method, headers });
  return { status: response.status, body: await response.json() };
}

before(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be configured to run monitoring tests");
  }

  process.env.JWT_SECRET = "apiwatch-monitor-test-secret-with-at-least-32-bytes";
  process.env.JWT_EXPIRES_IN = "15m";
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: "apiwatch_monitoring_test",
  });

  const passwordHash = await bcrypt.hash("test-password", 4);
  [owner, otherUser] = await User.create([
    { name: "Monitor Owner", email: newEmail(), passwordHash },
    { name: "Other Monitor Owner", email: newEmail(), passwordHash },
  ]);
  userIds.push(owner.id, otherUser.id);
  ownerToken = createToken(owner.id);
  otherToken = createToken(otherUser.id);
  [ownedApi, otherApi, secondaryApi, unsupportedApi] = await MonitoredApi.create([
    { name: "Owned API", url: "https://public.example/health", method: "GET", user: owner.id },
    { name: "Other API", url: "https://public.example/health", method: "GET", user: otherUser.id },
    { name: "Secondary API", url: "https://public.example/health", method: "GET", user: owner.id },
    { name: "Unsupported API", url: "https://public.example/health", method: "GET", user: owner.id },
  ]);
  await MonitoredApi.collection.updateOne(
    { _id: unsupportedApi._id },
    { $set: { method: "DELETE" } },
  );
  unsupportedApi.method = "DELETE";
  apiIds.push(ownedApi.id, otherApi.id, secondaryApi.id, unsupportedApi.id);

  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await MonitoringResult.deleteMany({ user: { $in: userIds } });
    await MonitoredApi.deleteMany({ _id: { $in: apiIds } });
    await User.deleteMany({ email: { $in: testEmails } });
  }
  if (server) {
    server.close();
    await once(server, "close");
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
});

test("manual check endpoint requires authentication and enforces API ownership", async () => {
  const unauthenticated = await request(`/api/apis/${ownedApi.id}/check`, { method: "POST" });
  assert.equal(unauthenticated.status, 401);

  const notOwner = await request(`/api/apis/${otherApi.id}/check`, {
    method: "POST",
    token: ownerToken,
  });
  assert.equal(notOwner.status, 404);

  const result = await request(`/api/apis/${unsupportedApi.id}/check`, {
    method: "POST",
    token: ownerToken,
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.status, "DOWN");
  assert.equal(result.body.data.failureType, "UNSUPPORTED_METHOD");
});

test("monitoring stores success, HTTP failure, connection failure, and unsupported method safely", async () => {
  const lookup = async () => [{ address: "93.184.216.34", family: 4 }];
  const successful = await monitoringService.checkApi(ownedApi, {
    lookup,
    request: async (options) => {
      assert.equal(options.address, "93.184.216.34");
      assert.equal(options.method, "GET");
      return { statusCode: 204 };
    },
  });
  assert.equal(successful.status, "UP");
  assert.equal(successful.httpStatusCode, 204);
  assert.equal(successful.failureType, null);
  assert.ok(successful.responseTimeMs >= 0);
  assert.ok(successful.checkedAt instanceof Date);

  const httpFailure = await monitoringService.checkApi(ownedApi, {
    lookup,
    request: async () => ({ statusCode: 503 }),
  });
  assert.equal(httpFailure.status, "DOWN");
  assert.equal(httpFailure.httpStatusCode, 503);
  assert.equal(httpFailure.failureType, "HTTP_ERROR");

  const connectionFailure = await monitoringService.checkApi(ownedApi, {
    lookup,
    request: async () => {
      const error = new Error("sensitive internal socket details");
      error.code = "ECONNREFUSED";
      throw error;
    },
  });
  assert.equal(connectionFailure.status, "DOWN");
  assert.equal(connectionFailure.failureType, "CONNECTION_ERROR");
  assert.equal(JSON.stringify(connectionFailure).includes("sensitive internal"), false);

  const unsupportedApi = { ...ownedApi.toObject(), method: "DELETE" };
  const unsupported = await monitoringService.checkApi(unsupportedApi, {
    lookup,
    request: async () => {
      throw new Error("must not send this request");
    },
  });
  assert.equal(unsupported.status, "DOWN");
  assert.equal(unsupported.failureType, "UNSUPPORTED_METHOD");

  const headApi = { ...ownedApi.toObject(), method: "HEAD" };
  const head = await monitoringService.checkApi(headApi, {
    lookup,
    request: async ({ method }) => {
      assert.equal(method, "HEAD");
      return { statusCode: 200 };
    },
  });
  assert.equal(head.status, "UP");
});

test("monitoring enforces timeout and response-size failures", async () => {
  const lookup = async () => [{ address: "93.184.216.34", family: 4 }];
  const timeout = await monitoringService.checkApi(ownedApi, {
    timeoutMs: 20,
    lookup,
    request: () => new Promise(() => {}),
  });
  assert.equal(timeout.status, "DOWN");
  assert.equal(timeout.failureType, "TIMEOUT");
  assert.ok(timeout.responseTimeMs >= 10);

  const largeResponse = await monitoringService.checkApi(ownedApi, {
    lookup,
    request: async () => {
      const error = new Error("response exceeded private data cap");
      error.failureType = "RESPONSE_TOO_LARGE";
      throw error;
    },
  });
  assert.equal(largeResponse.status, "DOWN");
  assert.equal(largeResponse.failureType, "RESPONSE_TOO_LARGE");
});

test("manual checks enforce per-API and per-user concurrency limits", async () => {
  const pendingRequest = () => new Promise(() => {});
  const options = {
    timeoutMs: 100,
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    request: pendingRequest,
  };
  const firstCheck = monitoringService.checkApi(ownedApi, options);

  await assert.rejects(() => monitoringService.checkApi(ownedApi, options), {
    code: "CHECK_LIMIT",
  });

  const secondCheck = monitoringService.checkApi(secondaryApi, options);
  await assert.rejects(() => monitoringService.checkApi(unsupportedApi, options), {
    code: "CHECK_LIMIT",
  });

  const rateLimited = await request(`/api/apis/${ownedApi.id}/check`, {
    method: "POST",
    token: ownerToken,
  });
  assert.equal(rateLimited.status, 429);
  assert.equal(rateLimited.body.success, false);

  const [firstResult, secondResult] = await Promise.all([firstCheck, secondCheck]);
  assert.equal(firstResult.failureType, "TIMEOUT");
  assert.equal(secondResult.failureType, "TIMEOUT");
});

test("monitoring re-resolves every redirect and blocks private or rebinding answers", async () => {
  let lookupCount = 0;
  const addresses = [
    [{ address: "93.184.216.34", family: 4 }],
    [{ address: "192.168.1.10", family: 4 }],
  ];
  const rebinding = await monitoringService.checkApi(ownedApi, {
    lookup: async () => addresses[lookupCount++] || addresses[1],
    request: async () => ({ statusCode: 302, location: "https://rebound.example/private" }),
  });
  assert.equal(rebinding.status, "DOWN");
  assert.equal(rebinding.failureType, "UNSAFE_TARGET");
  assert.equal(lookupCount, 2);

  const localhostRedirect = await monitoringService.checkApi(ownedApi, {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    request: async () => ({ statusCode: 302, location: "http://localhost/private" }),
  });
  assert.equal(localhostRedirect.status, "DOWN");
  assert.equal(localhostRedirect.failureType, "UNSAFE_TARGET");

  safeRedirectCalls = 0;
  const safeRedirect = await monitoringService.checkApi(ownedApi, {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    request: async ({ address }) => {
      assert.equal(address, "93.184.216.34");
      if (safeRedirectCalls++ === 0) {
        return { statusCode: 302, location: "/final" };
      }
      return { statusCode: 200 };
    },
  });
  assert.equal(safeRedirect.status, "UP");
  assert.equal(safeRedirectCalls, 2);

  const redirectLimit = await monitoringService.checkApi(ownedApi, {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    request: async () => ({ statusCode: 302, location: "/next" }),
  });
  assert.equal(redirectLimit.status, "DOWN");
  assert.equal(redirectLimit.failureType, "REDIRECT_LIMIT");

  const privateInitial = await monitoringService.checkApi(
    { ...ownedApi.toObject(), url: "https://private.example/" },
    {
      lookup: async () => [{ address: "10.0.0.8", family: 4 }],
      request: async () => {
        throw new Error("unsafe destination must not connect");
      },
    },
  );
  assert.equal(privateInitial.failureType, "UNSAFE_TARGET");

  const dnsFailure = await monitoringService.checkApi(ownedApi, {
    lookup: async () => {
      const error = new Error("private resolver internals");
      error.code = "ENOTFOUND";
      throw error;
    },
    request: async () => {
      throw new Error("DNS failure must not connect");
    },
  });
  assert.equal(dnsFailure.failureType, "DNS_FAILURE");
});

test("pinned HTTP request uses the supplied IP and preserves the URL hostname", async () => {
  let hostHeader;
  const localServer = http.createServer((req, res) => {
    hostHeader = req.headers.host;
    res.statusCode = 200;
    res.end("response body is discarded");
  });
  localServer.listen(0, "127.0.0.1");
  await once(localServer, "listening");

  try {
    const url = new URL(`http://pinned.example:${localServer.address().port}/health`);
    const result = await requestPinned({
      url,
      method: "GET",
      address: "127.0.0.1",
      family: 4,
      timeoutMs: 1000,
      maxResponseBytes: 64 * 1024,
      onRequest() {},
    });
    assert.equal(result.statusCode, 200);
    assert.equal(hostHeader, `pinned.example:${localServer.address().port}`);
  } finally {
    localServer.close();
    await once(localServer, "close");
  }
});

test("pinned HTTP transport aborts responses that exceed the configured size cap", async () => {
  const localServer = http.createServer((_req, res) => {
    res.write(Buffer.alloc(1024));
    res.end(Buffer.alloc(1024));
  });
  localServer.listen(0, "127.0.0.1");
  await once(localServer, "listening");

  try {
    await assert.rejects(
      () =>
        requestPinned({
          url: new URL(`http://pinned.example:${localServer.address().port}/large`),
          method: "GET",
          address: "127.0.0.1",
          family: 4,
          timeoutMs: 1000,
          maxResponseBytes: 512,
          onRequest() {},
        }),
      (error) => error.failureType === "RESPONSE_TOO_LARGE",
    );
  } finally {
    localServer.close();
    await once(localServer, "close");
  }
});
