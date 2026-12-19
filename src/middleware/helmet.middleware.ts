import type { RequestHandler } from "express";
import helmet from "helmet";

/**
 * Helmet security headers tailored to this API:
 * - crossOriginResourcePolicy = "cross-origin" so Nuxt frontend/admin on
 *   separate origins can load static images from /uploads without CORP blocks.
 * - HSTS enabled only in production so local HTTP development is never pinned.
 * - Relaxed inline script/style CSP only for HTML tools (/docs Swagger UI and
 *   /dev/logs single-file viewer), while keeping strict CSP defaults everywhere else.
 */
export function createHelmetMiddleware(isProduction: boolean): RequestHandler {
  const strictHelmet = helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    strictTransportSecurity: isProduction
      ? { maxAge: 15_552_000, includeSubDomains: true }
      : false,
  });

  const htmlToolHelmet = helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    strictTransportSecurity: isProduction
      ? { maxAge: 15_552_000, includeSubDomains: true }
      : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  });

  return (req, res, next) => {
    const reqPath = req.path;
    if (
      reqPath === "/docs" ||
      reqPath.startsWith("/docs/") ||
      reqPath === "/dev/logs" ||
      reqPath.startsWith("/dev/logs/")
    ) {
      return htmlToolHelmet(req, res, next);
    }
    return strictHelmet(req, res, next);
  };
}

const helmetMiddleware = createHelmetMiddleware(
  process.env.NODE_ENV === "production",
);

export default helmetMiddleware;
