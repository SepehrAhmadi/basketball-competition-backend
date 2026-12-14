import crypto from "node:crypto";
import type { Request, RequestHandler } from "express";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";
import defaultLogger from "../logger/logger.ts";

const REQUEST_ID_HEADER = "x-request-id";
const VALID_REQUEST_ID = /^[a-zA-Z0-9._-]{1,128}$/;

const IGNORED_PATH_PREFIXES = [
  "/uploads",
  "/docs",
  "/dev/logs",
  "/favicon.ico",
] as const;

export function getRequestId(req: Pick<IncomingMessage, "id"> & { headers?: IncomingMessage["headers"] }): string {
  if (typeof req.id === "string" && req.id) {
    return req.id;
  }
  if (typeof req.id === "number") {
    return String(req.id);
  }
  const headerVal = req.headers?.[REQUEST_ID_HEADER];
  if (typeof headerVal === "string" && VALID_REQUEST_ID.test(headerVal.trim())) {
    return headerVal.trim();
  }
  return "";
}

function shouldIgnoreRequest(req: IncomingMessage): boolean {
  const rawUrl = req.url ?? "";
  const pathname = rawUrl.split("?")[0] ?? "";
  return IGNORED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function createHttpLoggerMiddleware(
  loggerInstance: Logger = defaultLogger,
): RequestHandler {
  const middleware = pinoHttp({
    logger: loggerInstance,
    wrapSerializers: false,
    genReqId(req: IncomingMessage, res: ServerResponse): string {
      const incoming = req.headers[REQUEST_ID_HEADER];
      const candidate =
        typeof incoming === "string" ? incoming.trim() : "";
      const id =
        candidate && VALID_REQUEST_ID.test(candidate)
          ? candidate
          : crypto.randomUUID();
      res.setHeader("X-Request-Id", id);
      return id;
    },
    customLogLevel(_req, res, err) {
      if (err || res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
    autoLogging: {
      ignore: shouldIgnoreRequest,
    },
    serializers: {
      req(req: IncomingMessage) {
        const expressReq = req as IncomingMessage & { originalUrl?: string; ip?: string };
        return {
          method: req.method,
          url: expressReq.originalUrl ?? req.url,
          remoteAddress: expressReq.ip ?? req.socket?.remoteAddress ?? null,
        };
      },
      res(res: ServerResponse) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
    customProps(req: IncomingMessage) {
      const expressReq = req as Request;
      return {
        requestId: getRequestId(expressReq),
        userId: expressReq.userId ?? null,
        module: "http",
      };
    },
    customSuccessMessage(req: IncomingMessage, res: ServerResponse) {
      const expressReq = req as IncomingMessage & { originalUrl?: string };
      return `${req.method} ${expressReq.originalUrl ?? req.url} ${res.statusCode}`;
    },
    customErrorMessage(req: IncomingMessage, res: ServerResponse) {
      const expressReq = req as IncomingMessage & { originalUrl?: string };
      return `${req.method} ${expressReq.originalUrl ?? req.url} ${res.statusCode}`;
    },
  });

  return middleware as unknown as RequestHandler;
}

const httpLogger = createHttpLoggerMiddleware();

export default httpLogger;
