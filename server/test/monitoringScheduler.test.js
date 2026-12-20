require("dotenv").config();

const assert = require("node:assert/strict");
const { EventEmitter, once } = require("node:events");
const { after, test } = require("node:test");
const express = require("express");
const mongoose = require("mongoose");
const MonitoredApi = require("../src/models/MonitoredApi");
const { startServer } = require("../src/server");
const {
  BATCH_SIZE,
  SCHEDULE,
  createMonitoringScheduler,
} = require("../src/services/monitoringScheduler");

const schedulerInstances = [];
const appServers = [];

after(async () => {
  await Promise.all(
    schedulerInstances.map((scheduler) => scheduler.stop()),
  );
  await Promise.all(
    appServers.map(
      (server) =>
        new Promise((resolve) => {
          if (!server.listening) return resolve();
          server.close(resolve);
        }),
    ),
  );
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

function fakeCron() {
  const tasks = [];
  return {
    tasks,
    schedule(expression, callback, options) {
      const task = {
        expression,
        callback,
        options,
        stopped: false,
        destroyed: false,
        stop() {
          this.stopped = true;
        },
        destroy() {
          this.destroyed = true;
        },
      };
      tasks.push(task);
      return task;
    },
  };
}

function fakeModel(apis, { error, onCursor } = {}) {
  return {
    find(filter) {
      assert.deepEqual(filter, { isActive: { $ne: false } });
      return {
        cursor() {
          onCursor?.();
          return {
            async *[Symbol.asyncIterator]() {
              if (error) throw error;
              for (const api of apis) yield api;
            },
          };
        },
      };
    },
  };
}

test("scheduler initializes once with a five-minute UTC cron and stops cleanly", async () => {
  const cron = fakeCron();
  const scheduler = createMonitoringScheduler({
    cronModule: cron,
    apiModel: fakeModel([]),
    checkApi: async () => {},
    logger: { info() {}, error() {} },
  });
  schedulerInstances.push(scheduler);

  const task = scheduler.start();
  assert.equal(scheduler.start(), task);
  assert.equal(cron.tasks.length, 1);
  assert.equal(task.expression, "*/5 * * * *");
  assert.equal(task.options.timezone, "UTC");
  assert.equal(task.options.noOverlap, true);
  assert.equal(BATCH_SIZE, 2);

  await task.callback();
  await scheduler.stop();
  assert.equal(task.stopped, true);
  assert.equal(task.destroyed, true);
});

test("scheduled scan handles empty API lists and database failures safely", async () => {
  let checks = 0;
  const empty = createMonitoringScheduler({
    cronModule: fakeCron(),
    apiModel: fakeModel([]),
    checkApi: async () => {
      checks += 1;
    },
    logger: { info() {}, error() {} },
  });
  schedulerInstances.push(empty);
  assert.deepEqual(await empty.runScheduledChecks(), { checked: 0, failed: 0 });
  assert.equal(checks, 0);

  const errors = [];
  const failedQuery = createMonitoringScheduler({
    cronModule: fakeCron(),
    apiModel: fakeModel([], { error: new Error("sensitive database detail") }),
    checkApi: async () => {},
    logger: { info() {}, error(...args) { errors.push(args); } },
  });
  schedulerInstances.push(failedQuery);
  assert.deepEqual(await failedQuery.runScheduledChecks(), {
    checked: 0,
    failed: 0,
    scanFailed: true,
  });
  assert.equal(errors.length, 1);
  assert.equal(JSON.stringify(errors).includes("sensitive database detail"), false);
});

test("scheduler uses existing check service in bounded batches and isolates individual failures", async () => {
  const apis = [
    { _id: "api-a1", user: "user-a" },
    { _id: "api-a2", user: "user-a" },
    { _id: "api-b1", user: "user-b" },
    { _id: "api-c1", user: "user-c" },
  ];
  const events = [];
  let active = 0;
  let maxActive = 0;
  const scheduler = createMonitoringScheduler({
    cronModule: fakeCron(),
    apiModel: fakeModel(apis),
    checkApi: async (api) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      events.push(`start:${api._id}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      if (api._id === "api-a2") throw new Error("remote details must not be logged");
      events.push(`finish:${api._id}`);
    },
    logger: { info() {}, error() {} },
  });
  schedulerInstances.push(scheduler);

  const result = await scheduler.runScheduledChecks();
  assert.deepEqual(result, { checked: 4, failed: 1 });
  assert.ok(maxActive <= BATCH_SIZE);
  assert.equal(events.includes("finish:api-c1"), true);
  assert.equal(events.at(-1), "finish:api-c1");
});

test("overlapping scheduler ticks share one active scan and shutdown waits for it", async () => {
  let cursorCalls = 0;
  let releaseCursor;
  const cursorGate = new Promise((resolve) => {
    releaseCursor = resolve;
  });
  const cron = fakeCron();
  const scheduler = createMonitoringScheduler({
    cronModule: cron,
    apiModel: fakeModel([{ _id: "api-a", user: "user-a" }], {
      onCursor() {
        cursorCalls += 1;
      },
    }),
    checkApi: async () => cursorGate,
    logger: { info() {}, error() {} },
  });
  schedulerInstances.push(scheduler);

  const task = scheduler.start();
  const firstTick = task.callback();
  await new Promise((resolve) => setImmediate(resolve));
  const secondTick = task.callback();
  assert.equal(cursorCalls, 1);

  let stopped = false;
  const stopping = scheduler.stop().then(() => {
    stopped = true;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(stopped, false);

  releaseCursor();
  await Promise.all([firstTick, secondTick, stopping]);
  assert.equal(stopped, true);
});

test("server starts scheduler after MongoDB connection and stops it on termination", async () => {
  const order = [];
  const scheduler = {
    start() {
      order.push("scheduler-start");
    },
    async stop() {
      order.push("scheduler-stop");
    },
  };
  const processObject = new EventEmitter();
  const logger = { info() {}, error() {} };
  const result = await startServer({
    connect: async () => {
      order.push("database-connect");
    },
    scheduler,
    expressApp: express(),
    disconnect: async () => {
      order.push("database-disconnect");
    },
    processObject,
    port: 0,
    logger,
  });
  appServers.push(result.server);

  assert.deepEqual(order, ["database-connect", "scheduler-start"]);
  const signalHandled = once(processObject, "SIGTERM");
  processObject.emit("SIGTERM");
  await signalHandled;
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(order, [
    "database-connect",
    "scheduler-start",
    "scheduler-stop",
    "database-disconnect",
  ]);
  await result.shutdown();
});

test("existing MonitoredApi records without isActive remain active by default", async () => {
  const api = new MonitoredApi({
    name: "Legacy API",
    url: "https://example.com/",
    user: new mongoose.Types.ObjectId(),
  });
  assert.equal(api.isActive, true);
});
