import { Router, type Request, type Response } from "express";
import prisma from "../config/db.config.ts";
import { createModuleLogger } from "../logger/logger.ts";

const router = Router();
const healthLogger = createModuleLogger("health");

router.get("/", async (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");

  const uptime = Math.floor(process.uptime());
  const timestamp = new Date().toISOString();

  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      status: "ok",
      database: "up",
      uptime,
      timestamp,
    });
  } catch (err) {
    healthLogger.error({ err }, "Health check database ping failed");

    res.status(503).json({
      status: "error",
      database: "down",
      uptime,
      timestamp,
    });
  }
});

export default router;
