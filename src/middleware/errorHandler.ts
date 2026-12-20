import type { Request, Response, NextFunction } from "express";
import multer from "multer";
import { Prisma } from "../prisma/generated/prisma/client.ts";
import AppError from "../utils/appError.ts";
import { messages } from "../language/message.ts";
import logger from "../logger/logger.ts";
import { getRequestId } from "./httpLogger.middleware.ts";
import { getLoggerConfig } from "../config/logger.config.ts";

interface ResolvedPrismaError {
  statusCode: number;
  message: string;
  logLevel: "warn" | "error";
  prismaCode?: string;
  prismaMeta?: Record<string, unknown>;
  includeErrInLog?: boolean;
}

function resolvePrismaError(err: unknown): ResolvedPrismaError | null {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const base = {
      prismaCode: err.code,
      prismaMeta: err.meta,
    };

    switch (err.code) {
      case "P2002":
        return {
          ...base,
          statusCode: 409,
          message: messages.error.database.duplicateRecord,
          logLevel: "warn",
        };
      case "P2025":
        return {
          ...base,
          statusCode: 404,
          message: messages.error.database.recordNotFound,
          logLevel: "warn",
        };
      case "P2003":
        return {
          ...base,
          statusCode: 409,
          message: messages.error.database.foreignKeyViolation,
          logLevel: "warn",
        };
      case "P2014":
        return {
          ...base,
          statusCode: 400,
          message: messages.error.database.relationViolation,
          logLevel: "warn",
        };
      case "P2000":
        return {
          ...base,
          statusCode: 400,
          message: messages.error.database.valueTooLong,
          logLevel: "warn",
        };
      case "P2024":
        return {
          ...base,
          statusCode: 503,
          message: messages.error.database.serviceUnavailable,
          logLevel: "error",
          includeErrInLog: true,
        };
      default:
        return {
          ...base,
          statusCode: 500,
          message: messages.error.database.internalError,
          logLevel: "error",
          includeErrInLog: true,
        };
    }
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    return {
      statusCode: 400,
      message: messages.error.database.invalidQueryData,
      logLevel: "warn",
      includeErrInLog: true,
    };
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    return {
      statusCode: 503,
      message: messages.error.database.serviceUnavailable,
      logLevel: "error",
      prismaCode: err.errorCode,
      includeErrInLog: true,
    };
  }

  if (
    err instanceof Prisma.PrismaClientUnknownRequestError ||
    err instanceof Prisma.PrismaClientRustPanicError
  ) {
    return {
      statusCode: 500,
      message: messages.error.database.internalError,
      logLevel: "error",
      includeErrInLog: true,
    };
  }

  return null;
}

const errorHandler = (
  err: AppError | Error,
  req: Request,
  res: Response,
  _next: NextFunction,
) => {
  const requestId = getRequestId(req);
  const baseContext = {
    module: "error-handler",
    requestId,
    userId: req.userId ?? null,
    method: req.method,
    url: req.originalUrl,
  };

  if (err instanceof AppError) {
    logger.warn(
      { ...baseContext, statusCode: err.statusCode },
      err.message,
    );
    return res
      .status(err.statusCode)
      .json({ statusCode: err.statusCode, message: err.message });
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? messages.error.upload.largeFile
        : err.message;
    logger.warn(
      { ...baseContext, statusCode: 400, multerCode: err.code },
      message,
    );
    return res.status(400).json({ statusCode: 400, message });
  }

  const prismaError = resolvePrismaError(err);
  if (prismaError) {
    const logContext = {
      ...baseContext,
      statusCode: prismaError.statusCode,
      ...(prismaError.prismaCode ? { prismaCode: prismaError.prismaCode } : {}),
      ...(prismaError.prismaMeta ? { prismaMeta: prismaError.prismaMeta } : {}),
      ...(prismaError.includeErrInLog ? { err } : {}),
    };

    if (prismaError.logLevel === "error") {
      logger.error(logContext, err.message || prismaError.message);
    } else {
      logger.warn(logContext, prismaError.message);
    }

    return res.status(prismaError.statusCode).json({
      statusCode: prismaError.statusCode,
      message: prismaError.message,
      ...(prismaError.statusCode >= 500 && requestId ? { requestId } : {}),
    });
  }

  logger.error(
    { ...baseContext, statusCode: 500, err },
    err.message || "Internal Server Error",
  );

  const isProduction = getLoggerConfig().isProduction;
  const responseMessage = isProduction
    ? "Internal Server Error"
    : err.message || "Internal Server Error";

  res.status(500).json({
    statusCode: 500,
    message: responseMessage,
    ...(requestId ? { requestId } : {}),
  });
};

export default errorHandler;
