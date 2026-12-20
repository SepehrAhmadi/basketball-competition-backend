import "./swagger/zod-extend.ts";
import "dotenv/config";
import "./config/env.config.ts";
import http from "node:http";
import app from "./app.ts";
import logger from "./logger/logger.ts";
import { registerProcessHandlers } from "./logger/processHandlers.ts";
import { initSocket } from "./realtime/socket.server.ts";
import { startBackgroundJobs } from "./jobs/index.ts";

const PORT = process.env.PORT || 8081;

const server = http.createServer(app);
initSocket(server);
registerProcessHandlers(server);

server.listen(PORT, () => {
  logger.info(
    { port: PORT, env: process.env.NODE_ENV || "develop" },
    `Server running on port ${PORT}`,
  );
  startBackgroundJobs();
});
