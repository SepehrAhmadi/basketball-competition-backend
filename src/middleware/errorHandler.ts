import type { Request, Response, NextFunction } from "express";
import multer from "multer";
import AppError from "../utils/appError.ts";
import { messages } from "../language/message.ts";
import logger from "../logger/logger.ts";
import { getRequestId } from "./httpLogger.middleware.ts";
import { getLoggerConfig } from "../config/logger.config.ts";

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
