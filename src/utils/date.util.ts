import moment from "moment-jalaali";

const JALALI_FORMAT = "jYYYY/jMM/jDD";
const JALALI_PATTERN = /^\d{4}\/\d{2}\/\d{2}$/;

export function jalaliToGregorian(value: string): Date {
  if (!JALALI_PATTERN.test(value)) {
    throw new Error("Invalid Jalali date format. Expected YYYY/MM/DD.");
  }

  const parsed = moment(value, JALALI_FORMAT, true);

  if (!parsed.isValid()) {
    throw new Error("Invalid Jalali date.");
  }

  return new Date(
    Date.UTC(parsed.year(), parsed.month(), parsed.date(), 12, 0, 0, 0),
  );
}

export function gregorianToJalali(value: Date | null): string | null {
  if (!value) return null;

  return moment.utc(value).format(JALALI_FORMAT);
}

export function jalaliToGregorianOrNull(
  value: string | null | undefined,
): Date | null {
  if (!value) return null;
  return jalaliToGregorian(value);
}

// Patch semantics: undefined → leave unchanged, null → clear, string → Jalali → Date
export function jalaliPatchValue(
  value: string | null | undefined,
): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return jalaliToGregorian(value);
}

export function sameDate(a: Date | null, b: Date | null): boolean {
  return (a?.getTime() ?? null) === (b?.getTime() ?? null);
}

export function todayInTehran(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
  }).format(now);
}

/** Start of "today in Tehran" as a UTC-midnight boundary (dates are stored at UTC noon). */
export function tehranDayStart(now: Date = new Date()): Date {
  return new Date(`${todayInTehran(now)}T00:00:00Z`);
}

/** Start of the UTC calendar day (00:00:00.000Z) for raw SQL DATE comparisons. */
export function dateDayStart(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0),
  );
}

/** End of the UTC calendar day (23:59:59.999Z) for raw SQL DATE comparisons. */
export function dateDayEnd(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999),
  );
}

/**
 * Converts a Jalali YYYY/MM/DD string into a UTC Date representing the
 * start (00:00:00.000) or end (23:59:59.999) of that day in Asia/Tehran.
 */
export function jalaliDateToTehranBoundary(
  value: string,
  boundary: "start" | "end",
): Date {
  const noonUtc = jalaliToGregorian(value);
  const isoDate = noonUtc.toISOString().slice(0, 10);
  return new Date(
    boundary === "start"
      ? `${isoDate}T00:00:00.000+03:30`
      : `${isoDate}T23:59:59.999+03:30`,
  );
}

/**
 * Returns the start and end dates of the current Jalali year (based on Asia/Tehran).
 */
export function currentJalaliYearRange(now: Date = new Date()): {
  dateFrom: Date;
  dateTo: Date;
  jalaliFrom: string;
  jalaliTo: string;
} {
  const tehranIso = todayInTehran(now);
  const jYear = moment.utc(tehranIso, "YYYY-MM-DD").jYear();
  const lastDay = moment.jIsLeapYear(jYear) ? 30 : 29;
  const jalaliFrom = `${jYear}/01/01`;
  const jalaliTo = `${jYear}/12/${lastDay}`;
  return {
    dateFrom: jalaliToGregorian(jalaliFrom),
    dateTo: jalaliToGregorian(jalaliTo),
    jalaliFrom,
    jalaliTo,
  };
}

/**
 * Returns a trailing N-day date range ending today (based on Asia/Tehran).
 */
export function trailingDaysRange(
  days: number,
  now: Date = new Date(),
): {
  dateFrom: Date;
  dateTo: Date;
  jalaliFrom: string;
  jalaliTo: string;
} {
  const tehranIso = todayInTehran(now);
  const endMoment = moment.utc(tehranIso, "YYYY-MM-DD");
  const startMoment = endMoment.clone().subtract(days, "days");
  const jalaliFrom = startMoment.format(JALALI_FORMAT);
  const jalaliTo = endMoment.format(JALALI_FORMAT);
  return {
    dateFrom: jalaliToGregorian(jalaliFrom),
    dateTo: jalaliToGregorian(jalaliTo),
    jalaliFrom,
    jalaliTo,
  };
}


