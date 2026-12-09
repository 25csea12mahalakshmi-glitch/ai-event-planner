// Small, dependency-free helpers for clock times and calendar dates.

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "09:30" -> 570. Returns NaN for anything that is not a valid HH:MM time. */
export function toMinutes(hhmm) {
  if (typeof hhmm !== 'string') return NaN;
  const m = TIME_RE.exec(hhmm.trim());
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 570 -> "09:30". Clamps to the same day (00:00 – 23:59). */
export function fromMinutes(mins) {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${h}:${mm}`;
}

export function isValidTime(hhmm) {
  return !Number.isNaN(toMinutes(hhmm));
}

/** Strict YYYY-MM-DD check that also rejects impossible dates like 2026-02-31. */
export function isValidDate(iso) {
  if (typeof iso !== 'string' || !DATE_RE.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

/** Whole days from `fromIso` to `toIso` (positive when `toIso` is later). */
export function daysBetween(fromIso, toIso) {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Shift an ISO date by `days` (can be negative). */
export function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Today's date as YYYY-MM-DD in the server's configured time zone (TZ env, default Asia/Kolkata). */
export function todayIso(timeZone = process.env.TZ || 'Asia/Kolkata') {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}
