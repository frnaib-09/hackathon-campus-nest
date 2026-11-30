// The API stores and returns UTC ISO strings. The UI works in the viewer's local time.

const pad = (n) => String(n).padStart(2, "0");

/** Date → "YYYY-MM-DD" in local time (for <input type="date">). */
export const toDateInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Date → "HH:MM" in local time (for <input type="time">). */
export const toTimeInput = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** "YYYY-MM-DD" + "HH:MM" (local) → Date, or null if incomplete. */
export function combine(date, time) {
  if (!date || !time) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  const out = new Date(y, m - 1, d, h, min, 0, 0);
  return Number.isNaN(out.getTime()) ? null : out;
}

/** Local date+time → UTC ISO string for the API. */
export const toApi = (date, time) => combine(date, time)?.toISOString() ?? null;

/** Next quarter hour from now, plus `addMinutes`. */
export function nextQuarter(addMinutes = 0) {
  const d = new Date(Date.now() + addMinutes * 60000);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15);
  return d;
}

/**
 * Default booking slot for the forms: starts at the next quarter hour after `leadMinutes` and
 * lasts `lengthMinutes`. The forms take one date with a start and end time, so a slot that would
 * run past midnight (e.g. 11:15 PM – 12:45 AM) is invalid; late in the day, use tomorrow 9:00 AM.
 */
export function defaultSlot(leadMinutes, lengthMinutes) {
  let start = nextQuarter(leadMinutes);
  let end = new Date(start.getTime() + lengthMinutes * 60000);
  if (end.toDateString() !== start.toDateString()) {
    start = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1, 9, 0, 0, 0);
    if (start.getTime() < Date.now()) start = nextQuarter(leadMinutes);
    end = new Date(start.getTime() + lengthMinutes * 60000);
  }
  return { start, end };
}

export const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export const fmtTime = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export const fmtDateTime = (iso) => `${fmtDate(iso)} · ${fmtTime(iso)}`;

/** "Tue, 2 Dec 2026 · 10:00 AM – 11:30 AM" (shows the end date too if it differs). */
export function fmtRange(start, end) {
  const s = new Date(start);
  const e = new Date(end);
  const sameDay = s.toDateString() === e.toDateString();
  return `${fmtDate(start)} · ${fmtTime(start)} – ${sameDay ? "" : `${fmtDate(end)} `}${fmtTime(end)}`;
}

export function fmtDuration(start, end) {
  const mins = Math.round((new Date(end) - new Date(start)) / 60000);
  if (mins <= 0) return "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(" ");
}

/** "in 2 days", "3 hours ago"… */
export function fromNow(iso) {
  const diff = (new Date(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const units = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, secs] of units) {
    if (Math.abs(diff) >= secs || unit === "minute") return rtf.format(Math.round(diff / secs), unit);
  }
  return "";
}
