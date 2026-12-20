require("dotenv").config();

process.env.CORS_ORIGINS = "http://localhost:5173";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const app = require("../src/app");
const User = require("../src/models/User");

const testEmails = [];
let server;
let baseUrl;

function newEmail() {
  const email = `apiwatch-test-${crypto.randomUUID()}@example.test`;
  testEmails.push(email);
  return email;
}

async function request(path, { method = "GET", body, token, origin } = {}) {
  const headers = {};
  if (body) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  if (origin) headers.origin = origin;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  return {
    status: response.status,
    body: await response.json(),
    headers: response.headers,
  };
}

before(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be configured to run authentication tests");
  }

  process.env.JWT_SECRET = "apiwatch-test-only-secret-with-at-least-32-bytes";
  process.env.JWT_EXPIRES_IN = "15m";

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: "apiwatch_auth_test",
  });
  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (testEmails.length && mongoose.connection.readyState === 1) {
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

test("registration validates input, creates a safe profile, and rejects duplicate email", async () => {
  const email = newEmail();
  const response = await request("/api/auth/register", {
    method: "POST",
    body: { name: " Ada ", email: ` ${email.toUpperCase()} `, password: "correct-horse" },
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.ok(response.body.token);
  assert.deepEqual(Object.keys(response.body.user).sort(), ["createdAt", "email", "id", "name"]);
  assert.equal(response.body.user.name, "Ada");
  assert.equal(response.body.user.email, email);

  const storedUser = await User.findOne({ email }).select("+passwordHash");
  assert.ok(storedUser.passwordHash);
  assert.notEqual(storedUser.passwordHash, "correct-horse");

  const duplicate = await request("/api/auth/register", {
    method: "POST",
    body: { name: "Another", email, password: "correct-horse" },
  });
  assert.equal(duplicate.status, 409);

  const invalid = await request("/api/auth/register", {
    method: "POST",
    body: { name: " ", email: "not-an-email", password: "short" },
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.success, false);
});

test("login verifies credentials and returns a token without password hash", async () => {
  const email = newEmail();
  await request("/api/auth/register", {
    method: "POST",
    body: { name: "Login User", email, password: "correct-horse" },
  });

  const login = await request("/api/auth/login", {
    method: "POST",
    body: { email, password: "correct-horse" },
  });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  assert.equal("passwordHash" in login.body.user, false);
  assert.equal("password" in login.body.user, false);

  const invalidCredentials = await request("/api/auth/login", {
    method: "POST",
    body: { email, password: "wrong-password" },
  });
  assert.equal(invalidCredentials.status, 401);
  assert.equal(invalidCredentials.body.message, "Invalid email or password");

  const missingFields = await request("/api/auth/login", {
    method: "POST",
    body: { email },
  });
  assert.equal(missingFields.status, 400);
});

test("the protected profile endpoint accepts a valid token and rejects invalid tokens", async () => {
  const email = newEmail();
  const registration = await request("/api/auth/register", {
    method: "POST",
    body: { name: "Profile User", email, password: "correct-horse" },
  });

  const profile = await request("/api/auth/me", { token: registration.body.token });
  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.email, email);
  assert.equal("passwordHash" in profile.body.user, false);

  const missing = await request("/api/auth/me");
  assert.equal(missing.status, 401);

  const invalid = await request("/api/auth/me", { token: "not-a-valid-token" });
  assert.equal(invalid.status, 401);

  const expiredToken = jwt.sign({}, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: -1,
    subject: registration.body.user.id,
  });
  const expired = await request("/api/auth/me", { token: expiredToken });
  assert.equal(expired.status, 401);
});

test("the health endpoint remains available", async () => {
  const response = await request("/api/health");
  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, "APIWatch backend is running");
  assert.ok(Number.isFinite(Date.parse(response.body.timestamp)));
});

test("CORS permits configured frontend origins and omits untrusted origins", async () => {
  const allowed = await request("/api/health", { origin: "http://localhost:5173" });
  assert.equal(allowed.headers.get("access-control-allow-origin"), "http://localhost:5173");

  const blocked = await request("/api/health", { origin: "https://untrusted.example" });
  assert.equal(blocked.headers.get("access-control-allow-origin"), null);
});
