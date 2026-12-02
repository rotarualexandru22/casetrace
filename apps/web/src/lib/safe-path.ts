export const HOME_PATH = "/alerts";

// Accepts only paths inside this app as a return target, never another site.
export function safeReturnPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return HOME_PATH;
  }
  return value.startsWith("/login") ? HOME_PATH : value;
}
