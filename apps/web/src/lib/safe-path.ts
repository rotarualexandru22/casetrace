export const HOME_PATH = "/alerts";
export const ANALYST_HOME_PATH = "/my-work";
export const QA_HOME_PATH = "/qa";

// A placeholder origin: a return path must still belong to it once parsed.
const APP_ORIGIN = "https://app.invalid";

// Accepts only paths inside this app as a return target, never another site.
export function safeReturnPath(value: string | null): string {
  // Browsers drop tabs and newlines and read "\" as "/", so such values are refused outright.
  if (!value || !value.startsWith("/") || /[\p{Cc}\\]/u.test(value)) return HOME_PATH;
  const url = new URL(value, APP_ORIGIN);
  // Dot segments can collapse into a path that starts like a host name.
  if (url.origin !== APP_ORIGIN || url.pathname.startsWith("//")) return HOME_PATH;
  return url.pathname.startsWith("/login") ? HOME_PATH : `${url.pathname}${url.search}`;
}
