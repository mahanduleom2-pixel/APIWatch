require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const monitoringScheduler = require("./services/monitoringScheduler");
const mongoose = require("mongoose");

const PORT = process.env.PORT || 5000;

async function startServer({
  connect = connectDB,
  scheduler = monitoringScheduler,
  expressApp = app,
  disconnect = () => mongoose.disconnect(),
  processObject = process,
  port = PORT,
  logger = console,
} = {}) {
  await connect();
  scheduler.start();

  const server = expressApp.listen(port);
  try {
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
  } catch (error) {
    await scheduler.stop();
    await disconnect();
    throw error;
  }
  logger.info(`APIWatch server listening on port ${port}`);

  let shutdownPromise;
  async function shutdown() {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      processObject.removeListener("SIGINT", handleSignal);
      processObject.removeListener("SIGTERM", handleSignal);
      await scheduler.stop();
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await disconnect();
      logger.info("APIWatch server shutdown complete");
    })();
    return shutdownPromise;
  }

  const handleSignal = () => {
    shutdown().catch((error) => {
      logger.error("APIWatch shutdown failed", {
        errorName: error && error.name ? error.name : "Error",
      });
      processObject.exitCode = 1;
    });
  };
  processObject.on("SIGINT", handleSignal);
  processObject.on("SIGTERM", handleSignal);

  return { server, shutdown };
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error("Failed to start APIWatch server", {
      errorName: error && error.name ? error.name : "Error",
    });
    process.exitCode = 1;
  });
}

module.exports = { startServer };
