import assert from "node:assert/strict";
import test from "node:test";
import type { Request } from "express";
import { envSchema } from "../../../../config/env.config.ts";
import { getAuthIdentifierKey } from "../../../../middleware/rateLimit.middleware.ts";
import { ConsoleSmsProvider } from "../../../../infrastructure/sms/providers/console.sms.provider.ts";
import { FixedSmsProvider } from "../../../../infrastructure/sms/providers/fixed.sms.provider.ts";
import {
  getFixedSmsCode,
  getSmsProviderName,
} from "../../../../infrastructure/sms/sms.factory.ts";
import {
  isValidIranPhone,
  normalizeIdentifier,
  normalizeIranPhone,
  toEnglishDigits,
} from "../../../../utils/phone.util.ts";
import {
  generateOtpCode,
  hashOtpCode,
  signOtpVerificationToken,
  verifyOtpCodeHash,
  verifyOtpVerificationToken,
} from "./auth.otp.ts";

test("toEnglishDigits converts Persian and Arabic-Indic digits to ASCII", () => {
  assert.equal(toEnglishDigits("۰۹۱۲۳۴۵۶۷۸۹"), "09123456789");
  assert.equal(toEnglishDigits("٠٩١٢٣٤٥٦٧٨٩"), "09123456789");
  assert.equal(toEnglishDigits("123۴۵٦"), "123456");
});

test("normalizeIranPhone and isValidIranPhone handle common Iranian formats", () => {
  assert.equal(normalizeIranPhone("09121234567"), "09121234567");
  assert.equal(normalizeIranPhone("۰۹۱۲-۱۲۳-۴۵۶۷"), "09121234567");
  assert.equal(normalizeIranPhone("+98 912 123 4567"), "09121234567");
  assert.equal(normalizeIranPhone("00989121234567"), "09121234567");
  assert.equal(normalizeIranPhone("989121234567"), "09121234567");
  assert.equal(normalizeIranPhone("9121234567"), "09121234567");

  assert.equal(isValidIranPhone("09121234567"), true);
  assert.equal(isValidIranPhone("02112345678"), false);
  assert.equal(isValidIranPhone("0912123456"), false);

  assert.equal(normalizeIdentifier("۰۹۱۲۱۲۳۴۵۶۷"), "09121234567");
  assert.equal(normalizeIdentifier("user@example.com"), "user@example.com");
});

test("hashOtpCode and verifyOtpCodeHash bind phone and purpose safely", () => {
  const hash = hashOtpCode("09121234567", "LOGIN", "123456");
  assert.equal(hash.length, 64);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(
    verifyOtpCodeHash(hash, hashOtpCode("09121234567", "LOGIN", "123456")),
    true,
  );
  assert.equal(
    verifyOtpCodeHash(hash, hashOtpCode("09121234567", "REGISTER", "123456")),
    false,
  );
  assert.equal(
    verifyOtpCodeHash(hash, hashOtpCode("09129999999", "LOGIN", "123456")),
    false,
  );
  assert.equal(verifyOtpCodeHash(hash, "invalid"), false);
});

test("generateOtpCode respects fixed code and random 6-digit format", () => {
  assert.equal(
    generateOtpCode("fixed", { SMS_FIXED_CODE: "654321" }),
    "654321",
  );
  assert.equal(generateOtpCode("fixed", {}), "123456");
  assert.equal(getFixedSmsCode({ SMS_FIXED_CODE: "abc" }), "123456");

  const randomCode = generateOtpCode("console", {});
  assert.match(randomCode, /^\d{6}$/);
});

test("signOtpVerificationToken and verifyOtpVerificationToken enforce purpose", () => {
  const previousSecret = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = "test-access-token-secret-value-1234567890";
  try {
    const token = signOtpVerificationToken(
      { otpId: 42, phone: "09121234567", purpose: "REGISTER" },
      600,
    );
    const verified = verifyOtpVerificationToken(token, "REGISTER");
    assert.deepEqual(verified, {
      otpId: 42,
      phone: "09121234567",
      purpose: "REGISTER",
    });

    assert.throws(() => verifyOtpVerificationToken(token, "RESET_PASSWORD"));
  } finally {
    process.env.ACCESS_TOKEN_SECRET = previousSecret;
  }
});

test("ConsoleSmsProvider and FixedSmsProvider dispatch cleanly", async () => {
  assert.equal(getSmsProviderName({}), "console");
  assert.equal(getSmsProviderName({ SMS_PROVIDER: "fixed" }), "fixed");
  assert.equal(getSmsProviderName({ SMS_PROVIDER: "sms" }), "sms");

  const consoleProvider = new ConsoleSmsProvider();
  const consoleResult = await consoleProvider.sendOtp({
    phone: "09121234567",
    code: "111222",
    purpose: "LOGIN",
    expiresInSeconds: 60,
  });
  assert.equal(consoleResult.provider, "console");

  const fixedProvider = new FixedSmsProvider();
  const fixedResult = await fixedProvider.sendOtp({
    phone: "09121234567",
    code: "123456",
    purpose: "REGISTER",
    expiresInSeconds: 60,
  });
  assert.equal(fixedResult.provider, "fixed");
});

test("envSchema forbids SMS_PROVIDER=fixed in production and validates sms credentials", () => {
  const baseProdEnv = {
    NODE_ENV: "production",
    BASE_URL: "https://api.example.com",
    DATABASE_HOST: "db.example.com",
    DATABASE_PORT: "3306",
    DATABASE_USER: "app",
    DATABASE_PASSWORD: "strong-password",
    DATABASE_NAME: "basketball",
    ACCESS_TOKEN_SECRET: "a".repeat(40),
    REFRESH_TOKEN_SECRET: "b".repeat(40),
  };

  const fixedProdResult = envSchema.safeParse({
    ...baseProdEnv,
    SMS_PROVIDER: "fixed",
    SMS_FIXED_CODE: "123456",
  });
  assert.equal(fixedProdResult.success, false);

  const missingSmsCreds = envSchema.safeParse({
    ...baseProdEnv,
    SMS_PROVIDER: "sms",
  });
  assert.equal(missingSmsCreds.success, false);

  const validSmsProd = envSchema.safeParse({
    ...baseProdEnv,
    SMS_PROVIDER: "sms",
    SMS_API_KEY: "api-key",
    SMS_API_URL: "https://sms.example.com/send",
    OTP_TTL_SECONDS: "60",
  });
  assert.equal(validSmsProd.success, true);

  const validFixedDev = envSchema.safeParse({
    ...baseProdEnv,
    NODE_ENV: "develop",
    SMS_PROVIDER: "fixed",
    SMS_FIXED_CODE: "123456",
  });
  assert.equal(validFixedDev.success, true);
});

test("getAuthIdentifierKey normalizes equivalent Iranian phone formats into one bucket", () => {
  const makeReq = (phone: string) =>
    ({ ip: "127.0.0.1", body: { phone } }) as unknown as Request;

  const expected = getAuthIdentifierKey(makeReq("09121234567"));
  for (const variant of [
    "+989121234567",
    "00989121234567",
    "989121234567",
    "۰۹۱۲۱۲۳۴۵۶۷",
    "0912-123-4567",
  ]) {
    assert.equal(getAuthIdentifierKey(makeReq(variant)), expected);
  }
});
