import crypto from "node:crypto";
import type { RequestHandler } from "express";
import {
  getLoggerConfig,
  type LoggerDashboardConfig,
} from "../config/logger.config.ts";

function constantTimeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function unauthorized(res: Parameters<RequestHandler>[1]) {
  res.setHeader("WWW-Authenticate", 'Basic realm="Developer Logs", charset="UTF-8"');
  return res.status(401).json({ statusCode: 401, message: "Unauthorized" });
}

export function createLogDashboardAuth(
  getDashboardConfig: () => LoggerDashboardConfig = () =>
    getLoggerConfig().dashboard,
): RequestHandler {
  return (req, res, next) => {
    const cfg = getDashboardConfig();

    // Fail-closed: if disabled or credentials are missing, pretend route does not exist.
    if (!cfg.enabled || !cfg.user || !cfg.pass) {
      return res.status(404).json({ statusCode: 404, message: "Not Found" });
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Basic ")) {
      return unauthorized(res);
    }

    const encoded = authHeader.slice(6).trim();
    if (!encoded) {
      return unauthorized(res);
    }

    let decoded = "";
    try {
      decoded = Buffer.from(encoded, "base64").toString("utf8");
    } catch {
      return unauthorized(res);
    }

    const separatorIndex = decoded.indexOf(":");
    if (separatorIndex === -1) {
      return unauthorized(res);
    }

    const providedUser = decoded.slice(0, separatorIndex);
    const providedPass = decoded.slice(separatorIndex + 1);

    const userMatches = constantTimeEqual(providedUser, cfg.user);
    const passMatches = constantTimeEqual(providedPass, cfg.pass);

    if (!userMatches || !passMatches) {
      return unauthorized(res);
    }

    return next();
  };
}

const logDashboardAuth = createLogDashboardAuth();

export default logDashboardAuth;
