import type http from "node:http";
import logger from "./logger.ts";
import prisma from "../config/db.config.ts";
import { closeSocket } from "../realtime/socket.server.ts";
import { stopBackgroundJobs } from "../jobs/index.ts";

let registered = false;

export function registerProcessHandlers(server: http.Server): void {
  if (registered) return;
  registered = true;

  let shuttingDown = false;

  async function shutdown(signal: string, exitCode = 0): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info({ signal }, "Graceful shutdown initiated");

    const forceTimer = setTimeout(() => {
      logger.fatal({ signal }, "Graceful shutdown timed out; forcing exit");
      process.exit(exitCode || 1);
    }, 10_000);
    forceTimer.unref?.();

    try {
      const stopJobsPromise = stopBackgroundJobs();
      await closeSocket();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
      await stopJobsPromise;
      await prisma.$disconnect();
    } catch (err) {
      logger.error({ err, signal }, "Error during graceful shutdown");
      exitCode = 1;
    } finally {
      logger.flush?.();
      process.exit(exitCode);
    }
  }

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM", 0);
  });

  process.on("SIGINT", () => {
    void shutdown("SIGINT", 0);
  });

  process.on("unhandledRejection", (reason) => {
    const err = reason instanceof Error ? reason : new Error(String(reason));
    logger.fatal({ err, module: "process" }, "Unhandled promise rejection");
  });

  process.on("uncaughtException", (err) => {
    logger.fatal({ err, module: "process" }, "Uncaught exception; shutting down");
    logger.flush?.();
    void shutdown("uncaughtException", 1);
  });
}
