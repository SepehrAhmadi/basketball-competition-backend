import assert from "node:assert/strict";
import test from "node:test";
import {
  getClearRefreshCookieOptions,
  getRefreshCookieOptions,
  getRefreshTokenTtlDays,
} from "./auth.cookies.ts";
import {
  getMaxActiveSessionsPerUser,
  hashSessionToken,
  isWithinRotationGraceWindow,
  normalizeIpAddress,
  normalizeUserAgent,
  parseDeviceLabel,
  ROTATION_GRACE_WINDOW_MS,
  signRefreshJwt,
  toSessionItem,
  verifyRefreshJwt,
} from "./auth.session.ts";

test("hashSessionToken returns deterministic 64-char SHA-256 hex digest", () => {
  const first = hashSessionToken("sample-token");
  const second = hashSessionToken("sample-token");
  const other = hashSessionToken("other-token");

  assert.equal(first.length, 64);
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.equal(first, second);
  assert.notEqual(first, other);
});

test("parseDeviceLabel detects browser and OS combinations cleanly", () => {
  assert.equal(
    parseDeviceLabel(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    ),
    "Chrome روی Windows",
  );
  assert.equal(
    parseDeviceLabel(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
    ),
    "Safari روی iOS",
  );
  assert.equal(
    parseDeviceLabel(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36",
    ),
    "Chrome روی Android",
  );
  assert.equal(
    parseDeviceLabel(
      "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0",
    ),
    "Firefox روی Linux",
  );
  assert.equal(
    parseDeviceLabel(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Edg/131.0.0.0",
    ),
    "Edge روی Windows",
  );
  assert.equal(parseDeviceLabel(null), "مرورگر ناشناس");
  assert.equal(parseDeviceLabel("   "), "مرورگر ناشناس");
});

test("normalizeIpAddress strips IPv4-mapped IPv6 prefix and caps length", () => {
  assert.equal(normalizeIpAddress("::ffff:127.0.0.1"), "127.0.0.1");
  assert.equal(normalizeIpAddress("  192.168.1.5  "), "192.168.1.5");
  assert.equal(normalizeIpAddress(""), null);
  assert.equal(normalizeIpAddress(null), null);
  assert.equal(normalizeIpAddress("a".repeat(100))?.length, 64);
});

test("normalizeUserAgent trims and caps length at 512 chars", () => {
  assert.equal(normalizeUserAgent("  "), null);
  assert.equal(normalizeUserAgent("  MyAgent/1.0  "), "MyAgent/1.0");
  assert.equal(normalizeUserAgent("x".repeat(700))?.length, 512);
});

test("isWithinRotationGraceWindow handles null, inside, boundary, and expired timestamps", () => {
  const now = new Date("2026-12-26T10:00:30.000Z");

  assert.equal(isWithinRotationGraceWindow(null, now), false);
  assert.equal(
    isWithinRotationGraceWindow(new Date(now.getTime() - 5_000), now),
    true,
  );
  assert.equal(
    isWithinRotationGraceWindow(
      new Date(now.getTime() - ROTATION_GRACE_WINDOW_MS),
      now,
    ),
    true,
  );
  assert.equal(
    isWithinRotationGraceWindow(
      new Date(now.getTime() - ROTATION_GRACE_WINDOW_MS - 1),
      now,
    ),
    false,
  );
  assert.equal(
    isWithinRotationGraceWindow(new Date(now.getTime() + 1_000), now),
    false,
  );
});

test("refresh token TTL and cookie options read from env safely", () => {
  assert.equal(getRefreshTokenTtlDays({}), 7);
  assert.equal(getRefreshTokenTtlDays({ REFRESH_TOKEN_TTL_DAYS: "14" }), 14);
  assert.equal(getRefreshTokenTtlDays({ REFRESH_TOKEN_TTL_DAYS: "0" }), 7);
  assert.equal(getRefreshTokenTtlDays({ REFRESH_TOKEN_TTL_DAYS: "abc" }), 7);
  assert.equal(getMaxActiveSessionsPerUser({}), 10);
  assert.equal(
    getMaxActiveSessionsPerUser({ MAX_ACTIVE_SESSIONS_PER_USER: "5" }),
    5,
  );

  const setOpts = getRefreshCookieOptions({
    NODE_ENV: "production",
    REFRESH_TOKEN_TTL_DAYS: "7",
  });
  const clearOpts = getClearRefreshCookieOptions({
    NODE_ENV: "production",
    REFRESH_TOKEN_TTL_DAYS: "7",
  });

  assert.equal(setOpts.httpOnly, true);
  assert.equal(setOpts.secure, true);
  assert.equal(setOpts.sameSite, "none");
  assert.equal(setOpts.path, "/");
  assert.equal(setOpts.maxAge, 7 * 24 * 60 * 60 * 1000);
  assert.equal("maxAge" in clearOpts, false);
  assert.equal(clearOpts.path, "/");
});

test("signRefreshJwt produces unique tokens back-to-back with sid and jti", () => {
  const previousSecret = process.env.REFRESH_TOKEN_SECRET;
  process.env.REFRESH_TOKEN_SECRET = "test-refresh-secret-value-for-unit-tests";

  try {
    const tokenA = signRefreshJwt(42, 7, 7);
    const tokenB = signRefreshJwt(42, 7, 7);

    assert.notEqual(tokenA, tokenB);
    assert.notEqual(hashSessionToken(tokenA), hashSessionToken(tokenB));

    const decodedA = verifyRefreshJwt(tokenA);
    const decodedB = verifyRefreshJwt(tokenB);

    assert.equal(decodedA.userId, 42);
    assert.equal(decodedA.sid, 7);
    assert.ok(decodedA.jti);
    assert.notEqual(decodedA.jti, decodedB.jti);
  } finally {
    process.env.REFRESH_TOKEN_SECRET = previousSecret;
  }
});

test("toSessionItem maps isCurrent and Persian device label accurately", () => {
  const now = new Date("2026-12-26T10:00:00.000Z");
  const item = toSessionItem(
    {
      id: 9,
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/130.0.0.0 Safari/537.36",
      ipAddress: "10.0.0.1",
      createdAt: now,
      lastUsedAt: now,
      expiresAt: new Date(now.getTime() + 7 * 86_400_000),
    },
    9,
  );

  assert.equal(item.id, 9);
  assert.equal(item.isCurrent, true);
  assert.equal(item.deviceLabel, "Chrome روی macOS");
  assert.equal(item.ipAddress, "10.0.0.1");
});
