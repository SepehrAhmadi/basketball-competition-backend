# Error Handling

## Response shapes

- Success: `{ statusCode, message, data }` via `sendResponse`.
- Error: `{ statusCode, message }` via `errorHandler` (`>= 500` responses also include `requestId`; unknown 500 responses hide raw `err.message` when `NODE_ENV === "production"`).

## Error type → layer → tool

| Error type | Raised in | Surfaced by |
|---|---|---|
| Invalid input shape | `validate` middleware | `AppError` 400 `path: message` |
| Record not found | service via `findOrFail` | `AppError` 404 |
| Forbidden / unauthorized | auth middleware or service | `AppError` 401/403 |
| File too large / wrong type | `createUploader` / multer | `errorHandler` 400 |
| Rate limit exceeded | `rateLimit` middleware | `AppError` 429 `messages.error.common.tooManyRequests` |
| Unique / FK conflict | service or `errorHandler` (`P2002`/`P2003`) | `AppError` / JSON 409 |
| Prisma not found / bad value | `errorHandler` (`P2025` / `P2014`, `P2000`, `PrismaClientValidationError`) | JSON 404 / 400 (`messages.error.database.*`) |
| DB pool / init unavailable | `errorHandler` (`P2024` / `PrismaClientInitializationError`) | JSON 503 + `requestId` |
| Unexpected / Prisma panic | anywhere | `errorHandler` 500 + `requestId` |

See `06-utilities.md` → `AppError` and `05-middleware.md` → `errorHandler` for definitions.

## Example flows

- Invalid input: `POST /teams` with bad body → `validate` fails → `AppError(400)` → `{ statusCode: 400, message: "name: Required" }`.
- Record not found: `GET /seasons/999` → service `findOrFail` → `AppError(404)` → `{ statusCode: 404, message: <season.notFound> }`.
