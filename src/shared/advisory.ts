// Structured "why" data returned next to `can` flags. An advisory is output
// data only: pure rules keep returning internal codes, mappers turn those
// codes into advisories at the response boundary.
export type AdvisorySeverity = "INFO" | "WARNING" | "BLOCKER";

export type AdvisoryParams = Record<
  string,
  string | number | boolean | null
>;

export interface Advisory<C extends string = string> {
  code: C;
  severity: AdvisorySeverity;
  message: string;
  params: AdvisoryParams;
}

export function makeAdvisory<C extends string>(
  code: C,
  severity: AdvisorySeverity,
  message: string,
  params: AdvisoryParams = {},
): Advisory<C> {
  const formatted =
    Object.keys(params).length > 0 ? formatMessage(message, params) : message;
  return { code, severity, message: formatted, params };
}

export function formatMessage(
  template: string,
  params: AdvisoryParams,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params && params[key] !== null && params[key] !== undefined
      ? String(params[key])
      : match,
  );
}
