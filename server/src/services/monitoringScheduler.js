const cron = require("node-cron");
const MonitoredApi = require("../models/MonitoredApi");
const monitoringService = require("./monitoringService");

const SCHEDULE = "*/5 * * * *";
const BATCH_SIZE = 2;
const DEFAULT_LOGGER = console;

function createMonitoringScheduler({
  cronModule = cron,
  apiModel = MonitoredApi,
  checkApi = monitoringService.checkApi,
  logger = DEFAULT_LOGGER,
} = {}) {
  let task;
  let scanPromise;
  let stopPromise;

  async function runBatches() {
    let checked = 0;
    let failed = 0;
    const batch = [];

    async function runBatch(items) {
      const groupsByOwner = new Map();

      for (const api of items) {
        const ownerId = api.user.toString();
        if (!groupsByOwner.has(ownerId)) groupsByOwner.set(ownerId, []);
        groupsByOwner.get(ownerId).push(api);
      }

      const ownerGroups = [...groupsByOwner.values()];
      await Promise.all(
        ownerGroups.map(async (group) => {
          for (const api of group) {
            try {
              await checkApi(api);
            } catch {
              failed += 1;
            } finally {
              checked += 1;
            }
          }
        }),
      );
    }

    for await (const api of apiModel.find({ isActive: { $ne: false } }).cursor()) {
      batch.push(api);
      if (batch.length === BATCH_SIZE) {
        await runBatch(batch.splice(0, BATCH_SIZE));
      }
    }

    if (batch.length) await runBatch(batch);
    return { checked, failed };
  }

  async function runScheduledChecks() {
    if (scanPromise) {
      logger.info("Automatic monitoring run skipped: previous run is still active");
      return scanPromise;
    }

    scanPromise = (async () => {
      try {
        const summary = await runBatches();
        logger.info("Automatic monitoring run finished", summary);
        return summary;
      } catch (error) {
        logger.error("Automatic monitoring scan failed", {
          errorName: error && error.name ? error.name : "Error",
        });
        return { checked: 0, failed: 0, scanFailed: true };
      } finally {
        scanPromise = undefined;
      }
    })();

    return scanPromise;
  }

  function start() {
    if (task) return task;

    task = cronModule.schedule(SCHEDULE, runScheduledChecks, {
      name: "apiwatch-automatic-monitoring",
      timezone: "UTC",
      noOverlap: true,
    });
    logger.info("Automatic monitoring scheduler started", { schedule: SCHEDULE });
    return task;
  }

  async function stop() {
    if (stopPromise) return stopPromise;
    if (!task && !scanPromise) return;

    stopPromise = (async () => {
      if (task) {
        task.stop();
        task.destroy();
        task = undefined;
      }
      if (scanPromise) await scanPromise;
      logger.info("Automatic monitoring scheduler stopped");
    })();

    try {
      await stopPromise;
    } finally {
      stopPromise = undefined;
    }
  }

  return { start, stop, runScheduledChecks };
}

const defaultScheduler = createMonitoringScheduler();

module.exports = {
  BATCH_SIZE,
  SCHEDULE,
  createMonitoringScheduler,
  runScheduledChecks: defaultScheduler.runScheduledChecks,
  start: defaultScheduler.start,
  stop: defaultScheduler.stop,
};
