import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "path";
import { fileURLToPath } from "url";
import swaggerUi from "swagger-ui-express";
import errorHandler from "./middleware/errorHandler.ts";
import corsOptions from "./config/corsOptions.ts";
import { rateLimitConfig } from "./config/rateLimit.config.ts";
import credentials from "./middleware/credentials.ts";
import helmetMiddleware from "./middleware/helmet.middleware.ts";
import httpLogger from "./middleware/httpLogger.middleware.ts";
import {
  globalApiLimiter,
  logDashboardLimiter,
} from "./middleware/rateLimit.middleware.ts";
import logDashboardRoutes from "./logger/dashboard/dashboard.routes.ts";
import healthRoutes from "./routes/health.routes.ts";
import routes from "./routes/index.ts";
import { openApiDocument } from "./swagger/swagger.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.set("trust proxy", rateLimitConfig.trustProxy);

app.use(helmetMiddleware);
app.use(credentials);
app.use(cors(corsOptions));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(cookieParser());
app.use("/", express.static(path.join(__dirname, "public")));
app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), {
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "default-src 'none'");
    },
  }),
);

// Interactive API docs, generated from the zod validation schemas
if (process.env.NODE_ENV !== "production") {
  app.use(
    "/docs",
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, {
      swaggerOptions: { docExpansion: "none" },
    }),
  );
}

app.use(httpLogger);

app.use("/health", healthRoutes);

app.use("/dev/logs", logDashboardLimiter, logDashboardRoutes);

app.use("/api/v1", globalApiLimiter, routes);

app.use(errorHandler); // must stay last

export default app;
