const DAY_MS = 86_400_000;

/** YYYY-MM-DD for the given instant in the given IANA timezone. */
export function dayKey(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** Shift a YYYY-MM-DD key by whole days. */
export function shiftDay(key: string, days: number) {
  const d = new Date(`${key}T00:00:00Z`);
  return new Date(d.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday for a YYYY-MM-DD key. */
export function weekday(key: string) {
  return new Date(`${key}T00:00:00Z`).getUTCDay();
}

export function formatDay(key: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "today", "tomorrow", "in 4 days", "in 3 weeks", "in 2 months". */
export function inDays(days: number) {
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 14) return `in ${days} days`;
  if (days < 60) return `in ${Math.round(days / 7)} weeks`;
  return `in ${Math.round(days / 30)} months`;
}

/** Compact interval: "1d", "6d", "3w", "4mo". */
export function shortInterval(days: number) {
  if (days < 14) return `${Math.max(1, days)}d`;
  if (days < 60) return `${Math.round(days / 7)}w`;
  return `${Math.round(days / 30)}mo`;
}
