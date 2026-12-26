import type { Request, Response, NextFunction } from "express";
import AppError from "../../utils/appError.ts";
import { getBearerToken, verifyAccessToken } from "./accessToken.utils.ts";

const verifyJWT = (req: Request, res: Response, next: NextFunction) => {
  // Publicly served files (e.g. photos, gallery images) skip auth entirely
  if (req.url.startsWith("/uploads")) {
    return next();
  }

  const token = getBearerToken(req.headers.authorization);

  if (!token) {
    return next(new AppError(401, "Unauthorized"));
  }

  try {
    const payload = verifyAccessToken(token);
    req.userId = payload.userId;
    req.roles = payload.roles;
    req.adminLevel = payload.adminLevel;
    req.permissions = payload.permissions;
    req.sessionId = payload.sessionId;
    next();
  } catch (err) {
    return next(new AppError(401, "Invalid token"));
  }
};

export default verifyJWT;
