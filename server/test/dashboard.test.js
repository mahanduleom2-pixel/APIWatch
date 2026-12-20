require("dotenv").config();

const assert = require("node:assert/strict");
const { once } = require("node:events");
const { after, before, test } = require("node:test");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const app = require("../src/app");
const MonitoredApi = require("../src/models/MonitoredApi");
const MonitoringResult = require("../src/models/MonitoringResult");
const User = require("../src/models/User");
const { createToken } = require("../src/utils/jwt");

const testEmails = [];
const userIds = [];
const apiIds = [];
let server;
let baseUrl;
let owner;
let otherUser;
let token;
let otherToken;
let upApi;
let downApi;
let unknownApi;
let otherApi;

function newEmail() {
  const email = `apiwatch-dashboard-test-${crypto.randomUUID()}@example.test`;
  testEmails.push(email);
  return email;
}

async function request(path, requestToken = token) {
  const headers = requestToken ? { authorization: `Bearer ${requestToken}` } : {};
  const response = await fetch(`${baseUrl}${path}`, { headers });
  return { status: response.status, body: await response.json() };
}

before(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be configured to run dashboard tests");
  }

  process.env.JWT_SECRET = "apiwatch-dashboard-test-secret-with-at-least-32-bytes";
  process.env.JWT_EXPIRES_IN = "15m";
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: "apiwatch_dashboard_test",
  });

  const passwordHash = await bcrypt.hash("test-password", 4);
  [owner, otherUser] = await User.create([
    { name: "Dashboard Owner", email: newEmail(), passwordHash },
    { name: "Other Dashboard User", email: newEmail(), passwordHash },
  ]);
  userIds.push(owner.id, otherUser.id);
  token = createToken(owner.id);
  otherToken = createToken(otherUser.id);

  [upApi, downApi, unknownApi, otherApi] = await MonitoredApi.create([
    { name: "Healthy", url: "https://healthy.example", user: owner.id, isActive: true },
    { name: "Broken", url: "https://broken.example", user: owner.id, isActive: false },
    { name: "Not checked", url: "https://unknown.example", user: owner.id },
    { name: "Other user's API", url: "https://other.example", user: otherUser.id },
  ]);
  apiIds.push(upApi.id, downApi.id, unknownApi.id, otherApi.id);

  const now = new Date();
  await MonitoringResult.create([
    {
      api: upApi.id,
      user: owner.id,
      status: "UP",
      httpStatusCode: 200,
      responseTimeMs: 120,
      checkedAt: new Date(now.getTime() - 10_000),
    },
    {
      api: upApi.id,
      user: owner.id,
      status: "DOWN",
      httpStatusCode: 500,
      responseTimeMs: 300,
      failureType: "HTTP_ERROR",
      checkedAt: new Date(now.getTime() - 20_000),
    },
    {
      api: downApi.id,
      user: owner.id,
      status: "DOWN",
      httpStatusCode: null,
      responseTimeMs: 75,
      failureType: "TIMEOUT",
      checkedAt: new Date(now.getTime() - 5_000),
    },
    {
      api: upApi.id,
      user: owner.id,
      status: "UP",
      responseTimeMs: 5_000,
      checkedAt: new Date(now.getTime() - 25 * 60 * 60 * 1000),
    },
    {
      api: otherApi.id,
      user: otherUser.id,
      status: "DOWN",
      responseTimeMs: 900,
      failureType: "HTTP_ERROR",
      checkedAt: now,
    },
  ]);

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
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

test("dashboard summary computes user-scoped API states and 24-hour check metrics", async () => {
  const unauthorized = await request("/api/dashboard/summary", null);
  assert.equal(unauthorized.status, 401);

  const response = await request("/api/dashboard/summary");
  assert.equal(response.status, 200);
  assert.equal(response.body.data.totalApis, 3);
  assert.equal(response.body.data.activeApis, 2);
  assert.equal(response.body.data.pausedApis, 1);
  assert.equal(response.body.data.upApis, 1);
  assert.equal(response.body.data.downApis, 1);
  assert.equal(response.body.data.unknownApis, 1);
  assert.equal(response.body.data.avgResponseTimeMs, 120);
  assert.equal(response.body.data.uptimePercent, 33.33);

  const byId = new Map(response.body.data.latestApis.map((api) => [api.id, api]));
  assert.equal(byId.get(upApi.id).status, "UP");
  assert.equal(byId.get(downApi.id).failureType, "TIMEOUT");
  assert.equal(byId.get(unknownApi.id).status, "UNKNOWN");
  assert.equal(response.body.data.latestApis.some((api) => api.name === "Other user's API"), false);
});

test("monitoring history is user-scoped, bounded, and filterable", async () => {
  const response = await request("/api/monitoring/history?limit=1&page=1&status=DOWN");
  assert.equal(response.status, 200);
  assert.equal(response.body.data.length, 1);
  assert.equal(response.body.pagination.total, 2);
  assert.equal(response.body.data[0].api.id, downApi.id);
  assert.equal(response.body.data[0].failureType, "TIMEOUT");

  const filteredByApi = await request(`/api/monitoring/history?apiId=${upApi.id}&limit=10`);
  assert.equal(filteredByApi.status, 200);
  assert.equal(filteredByApi.body.data.length, 3);
  assert.ok(filteredByApi.body.data.every((result) => result.api.id === upApi.id));

  const invalidLimit = await request("/api/monitoring/history?limit=1000");
  assert.equal(invalidLimit.status, 400);
  const invalidStatus = await request("/api/monitoring/history?status=UNKNOWN");
  assert.equal(invalidStatus.status, 400);
  const invalidApiId = await request("/api/monitoring/history?apiId=bad");
  assert.equal(invalidApiId.status, 400);

  const otherHistory = await request("/api/monitoring/history", otherToken);
  assert.equal(otherHistory.body.data.length, 1);
  assert.notEqual(otherHistory.body.data[0].api.id, upApi.id);
});
