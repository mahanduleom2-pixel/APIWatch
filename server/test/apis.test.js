require("dotenv").config();

const assert = require("node:assert/strict");
const { once } = require("node:events");
const { after, before, test } = require("node:test");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const app = require("../src/app");
const MonitoredApi = require("../src/models/MonitoredApi");
const User = require("../src/models/User");
const { createToken } = require("../src/utils/jwt");
const { validateUrl } = require("../src/utils/urlSecurity");

const testEmails = [];
const testUserIds = [];
let server;
let baseUrl;
let owner;
let otherUser;
let ownerToken;
let otherToken;

function newEmail() {
  const email = `apiwatch-api-test-${crypto.randomUUID()}@example.test`;
  testEmails.push(email);
  return email;
}

async function request(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

before(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be configured to run API-management tests");
  }

  process.env.JWT_SECRET = "apiwatch-api-test-secret-with-at-least-32-bytes";
  process.env.JWT_EXPIRES_IN = "15m";
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: "apiwatch_management_test",
  });

  const passwordHash = await bcrypt.hash("test-password", 4);
  [owner, otherUser] = await User.create([
    { name: "API Owner", email: newEmail(), passwordHash },
    { name: "Other Owner", email: newEmail(), passwordHash },
  ]);
  testUserIds.push(owner.id, otherUser.id);
  ownerToken = createToken(owner.id);
  otherToken = createToken(otherUser.id);

  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await MonitoredApi.deleteMany({ user: { $in: testUserIds } });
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

test("API CRUD is protected and scoped to the authenticated owner", async () => {
  const noAuth = await request("/api/apis");
  assert.equal(noAuth.status, 401);

  const invalidAuth = await request("/api/apis", { token: "invalid-token" });
  assert.equal(invalidAuth.status, 401);

  const created = await request("/api/apis", {
    method: "POST",
    token: ownerToken,
    body: {
      name: " Health endpoint ",
      url: "https://8.8.8.8/health",
      description: "  Production health  ",
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.success, true);
  assert.equal(created.body.data.name, "Health endpoint");
  assert.equal(created.body.data.method, "GET");
  assert.equal(created.body.data.description, "Production health");
  const apiId = created.body.data.id;

  const list = await request("/api/apis", { token: ownerToken });
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].id, apiId);

  const detail = await request(`/api/apis/${apiId}`, { token: ownerToken });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.url, "https://8.8.8.8/health");

  const update = await request(`/api/apis/${apiId}`, {
    method: "PUT",
    token: ownerToken,
    body: { name: "Updated health", url: "https://1.1.1.1/status", method: "HEAD" },
  });
  assert.equal(update.status, 200);
  assert.equal(update.body.data.name, "Updated health");
  assert.equal(update.body.data.method, "HEAD");
  assert.equal(update.body.data.description, "");

  for (const [method, suffix] of [
    ["GET", ""],
    ["PUT", ""],
    ["DELETE", ""],
  ]) {
    const response = await request(`/api/apis/${apiId}${suffix}`, {
      method,
      token: otherToken,
      ...(method === "PUT"
        ? { body: { name: "Hijack", url: "https://8.8.8.8/" } }
        : {}),
    });
    assert.equal(response.status, 404);
    assert.equal(response.body.message, "API not found");
  }

  const otherList = await request("/api/apis", { token: otherToken });
  assert.deepEqual(otherList.body.data, []);

  const deleted = await request(`/api/apis/${apiId}`, {
    method: "DELETE",
    token: ownerToken,
  });
  assert.equal(deleted.status, 200);

  const missing = await request(`/api/apis/${apiId}`, { token: ownerToken });
  assert.equal(missing.status, 404);
});

test("API management validates required fields, methods, and supported request fields", async () => {
  const missingFields = await request("/api/apis", {
    method: "POST",
    token: ownerToken,
    body: { name: "Missing URL" },
  });
  assert.equal(missingFields.status, 400);
  assert.equal(missingFields.body.success, false);
  assert.equal(typeof missingFields.body.errors.url, "string");

  const badMethod = await request("/api/apis", {
    method: "POST",
    token: ownerToken,
    body: { name: "Bad method", url: "https://8.8.8.8", method: "POST" },
  });
  assert.equal(badMethod.status, 400);
  assert.equal(typeof badMethod.body.errors.method, "string");

  const validApi = await request("/api/apis", {
    method: "POST",
    token: ownerToken,
    body: { name: "Update validation", url: "https://8.8.8.8/health" },
  });
  assert.equal(validApi.status, 201);

  const invalidMethodUpdate = await request(`/api/apis/${validApi.body.data.id}`, {
    method: "PUT",
    token: ownerToken,
    body: {
      name: "Update validation",
      url: "https://8.8.8.8/health",
      method: "POST",
    },
  });
  assert.equal(invalidMethodUpdate.status, 400);
  assert.equal(typeof invalidMethodUpdate.body.errors.method, "string");
  assert.equal((await MonitoredApi.findById(validApi.body.data.id)).method, "GET");

  const extraField = await request("/api/apis", {
    method: "POST",
    token: ownerToken,
    body: {
      name: "Unexpected field",
      url: "https://8.8.8.8",
      user: otherUser.id,
    },
  });
  assert.equal(extraField.status, 400);
});

test("API active flag can pause scheduled monitoring and defaults to active", async () => {
  const created = await request("/api/apis", {
    method: "POST",
    token: ownerToken,
    body: {
      name: "Paused API",
      url: "https://8.8.8.8/health",
      isActive: false,
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.isActive, false);
  assert.equal((await MonitoredApi.findById(created.body.data.id)).isActive, false);

  const updated = await request(`/api/apis/${created.body.data.id}`, {
    method: "PUT",
    token: ownerToken,
    body: {
      name: "Still paused",
      url: "https://8.8.8.8/health",
    },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.isActive, false);
  assert.equal((await MonitoredApi.findById(created.body.data.id)).isActive, false);

  const resumed = await request(`/api/apis/${created.body.data.id}`, {
    method: "PUT",
    token: ownerToken,
    body: {
      name: "Resumed API",
      url: "https://8.8.8.8/health",
      isActive: true,
    },
  });
  assert.equal(resumed.status, 200);
  assert.equal(resumed.body.data.isActive, true);
  assert.equal((await MonitoredApi.findById(created.body.data.id)).isActive, true);

  const invalid = await request("/api/apis", {
    method: "POST",
    token: ownerToken,
    body: {
      name: "Bad flag",
      url: "https://8.8.8.8/health",
      isActive: "false",
    },
  });
  assert.equal(invalid.status, 400);
});

test("URL validation blocks unsafe schemes, local targets, metadata, and sensitive ports", async () => {
  const blockedUrls = [
    "file:///etc/passwd",
    "http://localhost/",
    "http://service.localhost/",
    "http://printer.local/",
    "http://db.internal/",
    "http://metadata.google.internal/",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.100.100.200/latest/meta-data/",
    "http://168.63.129.16/",
    "http://127.0.0.1/",
    "http://10.0.0.1/",
    "http://172.16.0.1/",
    "http://192.168.1.10/",
    "http://169.254.10.2/",
    "http://[::1]/",
    "http://[fc00::1]/",
    "http://[fe80::1]/",
    "http://[::ffff:8.8.8.8]/",
    "http://user:pass@8.8.8.8/",
    "http://8.8.8.8/#fragment",
    "http://8.8.8.8:22/",
  ];

  for (const url of blockedUrls) {
    await assert.rejects(() => validateUrl(url), { status: 400 }, url);
  }

  assert.equal(await validateUrl("https://8.8.8.8/health"), "https://8.8.8.8/health");
  assert.equal(
    await validateUrl("https://[2001:4860:4860::8888]/health"),
    "https://[2001:4860:4860::8888]/health",
  );
});

test("DNS validation rejects lookup failures, empty results, and any mixed/private answer", async () => {
  const lookup = async () => [{ address: "93.184.216.34", family: 4 }];
  assert.equal(await validateUrl("https://public.example/health", { lookup }), "https://public.example/health");

  await assert.rejects(
    () => validateUrl("https://mixed.example/", {
      lookup: async () => [
        { address: "93.184.216.34", family: 4 },
        { address: "192.168.1.1", family: 4 },
      ],
    }),
    { status: 400 },
  );
  await assert.rejects(
    () => validateUrl("https://unresolved.example/", { lookup: async () => [] }),
    { status: 400 },
  );
  await assert.rejects(
    () => validateUrl("https://failed.example/", {
      lookup: async () => {
        throw new Error("DNS unavailable");
      },
    }),
    { status: 400 },
  );
});
