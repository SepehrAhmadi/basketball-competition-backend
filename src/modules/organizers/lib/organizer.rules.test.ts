import test from "node:test";
import assert from "node:assert/strict";
import {
  canChangeOrganizerSlug,
  isValidWebsiteUrl,
  normalizeOptionalPersianField,
  normalizeOptionalPhone,
  normalizeOptionalWebsite,
  normalizeOrganizerSlug,
  resolveMediaFieldUpdate,
  validateOrganizerSlug,
} from "./organizer.rules.ts";
import {
  createOrganizerSchema,
  updateOrganizerProfileSchema,
} from "../organizers.validation.ts";

test("normalizeOrganizerSlug trims and lowercases input", () => {
  assert.equal(
    normalizeOrganizerSlug("  Tehran-Basketball  "),
    "tehran-basketball",
  );
});

test("validateOrganizerSlug accepts valid slugs and normalizes case", () => {
  assert.deepEqual(validateOrganizerSlug("  Tehran-Basketball-2026 "), {
    valid: true,
    slug: "tehran-basketball-2026",
  });
  assert.deepEqual(validateOrganizerSlug("abc"), { valid: true, slug: "abc" });
  assert.deepEqual(validateOrganizerSlug("a".repeat(60)), {
    valid: true,
    slug: "a".repeat(60),
  });
});

test("validateOrganizerSlug rejects invalid formats and length bounds", () => {
  for (const bad of [
    "ab",
    "a".repeat(61),
    "-leading",
    "trailing-",
    "double--hyphen",
    "has space",
    "under_score",
    "تهران",
    "slug!",
  ]) {
    assert.deepEqual(validateOrganizerSlug(bad), {
      valid: false,
      slug: normalizeOrganizerSlug(bad),
      reason: "INVALID_FORMAT",
    });
  }
});

test("validateOrganizerSlug rejects reserved slugs", () => {
  for (const reserved of ["admin", "OPS", "api", "panel", "check-slug", "pricing"]) {
    assert.deepEqual(validateOrganizerSlug(reserved), {
      valid: false,
      slug: normalizeOrganizerSlug(reserved),
      reason: "RESERVED",
    });
  }
});

test("canChangeOrganizerSlug allows edits only before verification", () => {
  assert.equal(canChangeOrganizerSlug("NONE"), true);
  assert.equal(canChangeOrganizerSlug("VERIFIED"), false);
  assert.equal(canChangeOrganizerSlug("OFFICIAL"), false);
});

test("optional normalizers preserve undefined, clear blank strings, and normalize text/phone/website", () => {
  assert.equal(normalizeOptionalPersianField(undefined), undefined);
  assert.equal(normalizeOptionalPersianField("   "), null);
  assert.equal(normalizeOptionalPersianField("  تهران بزرگ ك ي  "), "تهران بزرگ ک ی");

  assert.equal(normalizeOptionalPhone(undefined), undefined);
  assert.equal(normalizeOptionalPhone("  "), null);
  assert.equal(normalizeOptionalPhone("۰۲۱-۸۸۰۰۱۱۲۲"), "021-88001122");

  assert.equal(normalizeOptionalWebsite(undefined), undefined);
  assert.equal(normalizeOptionalWebsite("  "), null);
  assert.equal(
    normalizeOptionalWebsite("  https://basket.ir  "),
    "https://basket.ir",
  );

  assert.equal(isValidWebsiteUrl("https://basket.ir"), true);
  assert.equal(isValidWebsiteUrl("http://basket.ir/leagues"), true);
  assert.equal(isValidWebsiteUrl("javascript:alert(1)"), false);
  assert.equal(isValidWebsiteUrl("ftp://basket.ir"), false);
  assert.equal(isValidWebsiteUrl("basket.ir"), false);
});

test("resolveMediaFieldUpdate gives precedence to new file over remove flag", () => {
  assert.deepEqual(
    resolveMediaFieldUpdate(true, "/uploads/organizers/new.png", true),
    { action: "REPLACE", url: "/uploads/organizers/new.png" },
  );
  assert.deepEqual(resolveMediaFieldUpdate(false, undefined, true), {
    action: "REMOVE",
  });
  assert.deepEqual(resolveMediaFieldUpdate(false, undefined, false), {
    action: "KEEP",
  });
  assert.deepEqual(resolveMediaFieldUpdate(false, undefined, undefined), {
    action: "KEEP",
  });
});

test("createOrganizerSchema defaults entityKind while updateOrganizerProfileSchema leaves omitted entityKind undefined", () => {
  const created = createOrganizerSchema.safeParse({
    name: "هیئت بسکتبال تهران",
    slug: "tehran-board",
    organizerType: "REGIONAL_BOARD",
  });
  assert.equal(created.success, true);
  if (created.success) {
    assert.equal(created.data.entityKind, "LEGAL_ENTITY");
  }

  const updated = updateOrganizerProfileSchema.safeParse({
    name: "نام جدید",
    removeLogo: "false",
  });
  assert.equal(updated.success, true);
  if (updated.success) {
    assert.equal(updated.data.entityKind, undefined);
    assert.equal(updated.data.removeLogo, false);
  }
});
