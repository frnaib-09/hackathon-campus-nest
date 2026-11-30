"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import Icon from "@/components/Icon";
import { useAuth } from "@/components/auth/AuthProvider";
import { RoleGate } from "@/components/dashboard/DashboardShell";
import QrModal from "@/components/dashboard/QrModal";
import { tokenFrom } from "@/components/dashboard/QrScanner";
import { Alert, Button, Card, CardTitle, Empty, Field, PageHeader, Spinner, StatusBadge, inputClass } from "@/components/dashboard/ui";
import { api, readApiError } from "@/lib/api";
import { submitCheckIn } from "@/lib/checkin";
import { fmtDateTime, fmtRange, fmtTime } from "@/lib/time";
import { useLoad } from "@/lib/useLoad";
import { NO_SHOW_MINUTES } from "@/lib/rooms";

/** Current time, refreshed every `ms` (keeps render pure). */
function useNow(ms = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** "4:07" from milliseconds. */
const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

const QrScanner = dynamic(() => import("@/components/dashboard/QrScanner"), { ssr: false });

export default function AttendancePage() {
  const { user } = useAuth();
  const params = useSearchParams();
  // Teachers who booked a meeting/event check the room in by scanning its door QR (?scan=1).
  const scan = user.role === "student" || params.get("scan") === "1";
  return (
    <RoleGate roles={["student", "teacher"]}>
      {scan ? <StudentCheckIn organizer={user.role !== "student"} /> : <TeacherAttendance />}
    </RoleGate>
  );
}

/* ───────────── student ───────────── */

function StudentCheckIn({ organizer = false }) {
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null); // { tone, text }
  const [busy, setBusy] = useState(false);
  const history = useLoad(organizer ? null : "/attendance/mine");

  async function checkIn(raw) {
    const digits = String(raw).replace(/\s+/g, "");
    const isCode = /^\d{6}$/.test(digits);
    const token = isCode ? null : tokenFrom(raw);
    if (!isCode && !token) {
      setResult({ tone: "error", text: "Enter the 6-digit code shown under the QR, or scan the QR code." });
      return;
    }
    setBusy(true);
    setResult({ tone: "info", text: "Checking you in… (your browser may ask to share your location)" });
    const r = await submitCheckIn(isCode ? { code: digits } : { token });
    if (r.ok) {
      const b = r.data.booking;
      setResult({ tone: r.data.already ? "info" : "success", text: `${r.data.message} (${b.room?.name}, ${fmtTime(b.start_at)}–${fmtTime(b.end_at)})` });
      setScanning(false);
      setCode("");
      history.reload();
    } else {
      setResult({ tone: "error", text: r.message });
    }
    setBusy(false);
  }

  const items = history.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={organizer ? "Check in your meeting or event" : "Check in"}
        text={
          organizer
            ? "Scan the QR code on the room door within the first minutes of your booking. That confirms the room is in use, so it isn't released as a no-show."
            : "Class: scan the QR code your teacher shows when class starts. Your own meeting or event: scan the QR on the room door to check the room in. It only works for the first few minutes, on your own phone, inside the room."
        }
      />

      <div className={`grid gap-6 ${organizer ? "max-w-xl" : "lg:grid-cols-[1fr_1.1fr]"}`}>
        <Card>
          <CardTitle>Scan the QR code</CardTitle>
          {result && (
            <Alert tone={result.tone} className="mb-4">
              {result.text}
            </Alert>
          )}
          {scanning ? (
            <>
              <QrScanner onScan={checkIn} paused={busy} />
              <Button variant="outline" className="mt-4 w-full" onClick={() => setScanning(false)}>
                Stop camera
              </Button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setScanning(true);
              }}
              className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-navy-200 text-navy-600 transition hover:border-brand-400 hover:bg-brand-50/40"
            >
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-500 text-white">
                <Icon name="camera" className="h-7 w-7" />
              </span>
              <span className="font-semibold text-navy-900">Open camera and scan</span>
              <span className="text-sm">You can also scan with your phone&apos;s camera app.</span>
            </button>
          )}

          <form
            className="mt-6 border-t border-navy-100 pt-5"
            onSubmit={(e) => {
              e.preventDefault();
              checkIn(code);
            }}
          >
            <p className="text-sm font-semibold text-navy-800">Can&apos;t scan? Enter the 6-digit code</p>
            <p className="mt-0.5 text-xs text-navy-500">It&apos;s shown under the room QR on your teacher&apos;s screen and changes every 5 minutes.</p>
            <div className="mt-2.5 flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123 456"
                maxLength={80}
                className={`${inputClass} font-mono text-lg tracking-[0.2em]`}
                aria-label="6-digit check-in code"
              />
              <Button type="submit" variant="dark" busy={busy} disabled={!code.trim()}>
                Check in
              </Button>
            </div>
          </form>
          <p className="mt-4 flex items-start gap-2 text-xs text-navy-500">
            <Icon name="shield" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
            Your account works on this device only, and we check that you are near the room. Lost your phone? Ask an admin to reset your device.
          </p>
        </Card>

        {!organizer && (
        <Card>
          <CardTitle>My check-ins</CardTitle>
          {history.loading && !history.data ? (
            <Spinner />
          ) : items.length === 0 ? (
            <Empty icon="qr" title="No check-ins yet" text="Your attended classes will be listed here." />
          ) : (
            <ul className="divide-y divide-navy-100">
              {items.map((a) => (
                <li key={a.id} className="flex items-start gap-3 py-3 first:pt-0">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
                    <Icon name="check" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-navy-900">{a.booking?.title}</p>
                    <p className="text-navy-500">
                      {a.booking?.room?.name} · {a.booking?.user?.name}
                    </p>
                    <p className="text-navy-400">
                      Checked in {fmtDateTime(a.checked_in_at)} {a.source === "manual" ? "· marked by teacher" : a.method === "code" ? "· with code" : "· QR"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        )}
      </div>
    </div>
  );
}

/* ───────────── teacher ───────────── */

function TeacherAttendance() {
  const params = useSearchParams();
  const router = useRouter();
  const selected = Number(params.get("booking")) || null;
  const sessions = useLoad("/bookings", { status: "approved", scope: "teaching", type: "class" });
  const list = sessions.data?.data ?? [];
  const now = useNow();
  const live = list.filter((b) => new Date(b.start_at) - 15 * 60000 <= now && new Date(b.end_at) > now);
  const upcoming = list.filter((b) => new Date(b.start_at) - 15 * 60000 > now).reverse();
  const past = list.filter((b) => new Date(b.end_at) <= now);

  const choose = (id) => router.replace(`/dashboard/attendance${id ? `?booking=${id}` : ""}`);

  if (selected) return <SessionAttendance bookingId={selected} onBack={() => choose(null)} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance"
        text={`Open a class to show its QR code. Each class has its own code, valid only for the first minutes of the class. If nobody checks in (and you don't start the session) within ${NO_SHOW_MINUTES} minutes, the booking is cancelled and the room goes to the waitlist.`}
      >
        <Button variant="outline" icon="qr" href="/dashboard/attendance?scan=1">
          Check in a meeting
        </Button>
      </PageHeader>
      {sessions.error && <Alert>{sessions.error}</Alert>}
      {sessions.loading && !sessions.data ? (
        <Spinner />
      ) : (
        <>
          <Section title="Happening now" items={live} empty="None of your approved bookings is running right now." choose={choose} />
          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Upcoming" items={upcoming} empty="No upcoming approved bookings." choose={choose} />
            <Section title="Past sessions" items={past} empty="No past sessions yet." choose={choose} />
          </div>
        </>
      )}
    </div>
  );
}

function Section({ title, items, empty, choose }) {
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      {items.length === 0 ? (
        <p className="text-sm text-navy-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-navy-100">
          {items.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => choose(b.id)} className="flex w-full items-center justify-between gap-3 py-3 text-left hover:text-brand-600">
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-navy-900">{b.title}</span>
                  <span className="block text-sm text-navy-500">
                    {b.room?.name} · {fmtRange(b.start_at, b.end_at)}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-navy-700">
                  <Icon name="users" className="h-4 w-4 text-navy-400" />
                  {b.attendance_count}
                  <Icon name="arrow" className="h-4 w-4 text-navy-400" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const METHOD_LABEL = { qr: "QR scan", code: "live code", manual: "added by hand" };

function SessionAttendance({ bookingId, onBack }) {
  const { user } = useAuth();
  const [showRoomQr, setShowRoomQr] = useState(false);
  const { data, error, loading, reload } = useLoad(`/bookings/${bookingId}/attendance`);
  const [studentId, setStudentId] = useState("");
  const [formError, setFormError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const booking = data?.booking;
  const items = data?.data ?? [];
  const now = useNow(1000);
  const active = booking && booking.status === "approved" && new Date(booking.end_at) > now;
  const isLive = active && new Date(booking.start_at) - 15 * 60000 <= now;

  // Live count: poll every 5 s while the session can still change.
  useEffect(() => {
    if (!active) return;
    const t = setInterval(reload, 5000);
    return () => clearInterval(t);
  }, [active, reload]);

  async function add(e, id = studentId) {
    e?.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      await api.post(`/bookings/${bookingId}/attendance`, { university_id: id.trim() });
      setStudentId("");
      reload();
    } catch (err) {
      const { message, fields } = readApiError(err);
      setFormError(fields.university_id || message);
    } finally {
      setBusy(false);
    }
  }

  async function startSession() {
    setBusy(true);
    setActionError(null);
    try {
      await api.post(`/bookings/${bookingId}/start`);
      reload();
    } catch (err) {
      setActionError(readApiError(err).message ?? "Could not start the session.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(a) {
    if (!confirm(`Remove ${a.student.name} from this attendance list?`)) return;
    setActionError(null);
    try {
      await api.delete(`/attendance/${a.id}`);
      reload();
    } catch (err) {
      setActionError(readApiError(err).message ?? "Could not remove this student.");
    }
  }

  function exportCsv() {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [
      ["Student ID", "Name", "Email", "Department", "Checked in", "Source"],
      ...items.map((a) => [a.student.university_id, a.student.name, a.student.email, a.student.department, new Date(a.checked_in_at).toLocaleString(), a.source]),
    ];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `attendance-${booking.room?.code}-${booking.start_at.slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-brand-600">
        <Icon name="arrow" className="h-4 w-4 rotate-180" /> All sessions
      </button>
      {error && <Alert>{error}</Alert>}
      {actionError && <Alert>{actionError}</Alert>}
      {loading && !data && <Spinner />}
      {booking && (
        <>
          <PageHeader
            title={booking.title}
            text={`${booking.room?.name} · ${fmtRange(booking.start_at, booking.end_at)}${booking.batch ? ` · Batch ${booking.batch} (booked by ${booking.user?.name})` : ""}`}
          >
            <StatusBadge booking={booking} />
            {isLive && (
              <Button variant="outline" icon="qr" onClick={() => setShowRoomQr(true)}>
                Room QR &amp; code
              </Button>
            )}
          </PageHeader>
          <QrModal key={showRoomQr ? booking.room?.id : "closed"} room={showRoomQr ? booking.room : null} onClose={() => setShowRoomQr(false)} />

          {booking.status === "cancelled" && (
            <Alert>
              {booking.auto_cancelled
                ? `This booking was cancelled automatically: nobody checked in within ${NO_SHOW_MINUTES} minutes, so the room was released.`
                : "This booking was cancelled."}
            </Alert>
          )}

          {active && (
            <CheckInStatus booking={booking} info={data} now={now} busy={busy} onStart={startSession} />
          )}

          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            {active ? <BookingQr bookingId={bookingId} info={data} now={now} /> : <PresentCount count={items.length} expected={booking.attendees} />}

            <div className="space-y-6">
              {active && <PresentCount count={items.length} expected={booking.attendees} live />}
              <Card className="h-fit">
                <CardTitle>Add a student by hand</CardTitle>
                <form onSubmit={add} className="space-y-3">
                  <Field label="Student ID" required error={formError} hint="For latecomers after the QR window closes, or students without a phone.">
                    <input value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="e.g. 20240001" className={inputClass} />
                  </Field>
                  <Button type="submit" busy={busy} disabled={!studentId.trim()} className="w-full" icon="plus">
                    Mark present
                  </Button>
                </form>
                {isLive && !items.some((a) => a.student.id === user.id) && (
                  <Button variant="outline" className="mt-3 w-full" icon="check" busy={busy} onClick={() => add(null, user.university_id ?? "")}>
                    Mark me present
                  </Button>
                )}
              </Card>
            </div>
          </div>

          <Card>
            <CardTitle
              action={
                items.length > 0 && (
                  <Button variant="outline" icon="download" onClick={exportCsv}>
                    CSV
                  </Button>
                )
              }
            >
              Present · {items.length}
              {booking.attendees ? <span className="font-normal text-navy-400"> of {booking.attendees} expected</span> : null}
            </CardTitle>
            {items.length === 0 ? (
              <Empty icon="users" title="Nobody has checked in yet" text="Students appear here a few seconds after they scan the QR code." />
            ) : (
              <ul className="grid gap-x-6 divide-y divide-navy-100 sm:grid-cols-2 sm:divide-y-0">
                {items.map((a, i) => (
                  <li key={a.id} className="flex animate-enter items-center justify-between gap-3 py-2.5 sm:border-b sm:border-navy-100">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-6 text-right text-sm text-navy-400 tabular-nums">{i + 1}</span>
                      <div className="min-w-0 text-sm">
                        <p className="truncate font-semibold text-navy-900">{a.student.name}</p>
                        <p className="text-navy-500">
                          {a.student.university_id} · {fmtTime(a.checked_in_at)} ·{" "}
                          <span className={a.source === "manual" ? "font-medium text-amber-700" : ""}>{METHOD_LABEL[a.method] ?? a.method}</span>
                          {a.distance_meters != null && ` · ${a.distance_meters} m away`}
                        </p>
                      </div>
                    </div>
                    <button type="button" onClick={() => remove(a)} aria-label={`Remove ${a.student.name}`} className="rounded-lg p-1.5 text-navy-400 hover:bg-red-50 hover:text-red-600">
                      <Icon name="trash" className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function PresentCount({ count, expected, live }) {
  return (
    <Card className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-navy-500">{live ? "Live attendance" : "Attendance"}</p>
        <p className="mt-1 text-5xl font-extrabold tracking-tight text-navy-900 tabular-nums" aria-live="polite">
          {count} <span className="text-2xl font-bold text-navy-500">present</span>
        </p>
        {expected ? <p className="mt-1 text-sm text-navy-400">of {expected} expected</p> : null}
      </div>
      {live && (
        <span className="flex items-center gap-2 text-xs font-medium text-navy-400">
          <span className="h-2 w-2 animate-ping-soft rounded-full bg-emerald-500" /> updates every 5 s
        </span>
      )}
    </Card>
  );
}

/** Whether the room has been checked in, with the auto-cancel deadline and a "Start session" button. */
function CheckInStatus({ booking, info, now, busy, onStart }) {
  const noShowAt = info?.no_show_at ? new Date(info.no_show_at) : null;
  const started = new Date(booking.start_at) <= now;

  if (info?.checked_in_at) {
    return (
      <Alert tone="success">
        <span className="flex items-center gap-2">
          <Icon name="check" className="h-4 w-4" />
          Room checked in at {fmtTime(info.checked_in_at)}. It won&apos;t be released as a no-show.
        </span>
      </Alert>
    );
  }

  return (
    <Alert tone="warning">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>
          Not checked in yet.{" "}
          {noShowAt && (started
            ? <>Unless a student scans or you start the session, the booking is cancelled in <b className="tabular-nums">{clock(noShowAt - now)}</b> and the room goes to the waitlist.</>
            : <>After the start, it is cancelled at {fmtTime(noShowAt)} if nobody checks in.</>)}
        </span>
        <Button variant="dark" icon="check" busy={busy} onClick={onStart}>
          Start session
        </Button>
      </div>
    </Alert>
  );
}

/** The booking's own QR, with a countdown to when it opens / expires. */
function BookingQr({ bookingId, info, now }) {
  const { data, error } = useLoad(`/bookings/${bookingId}/qr`);
  const box = useRef(null);
  const [copied, setCopied] = useState(false);
  const w = info?.window;
  if (!w) return null;

  // The countdown is a display aid; the API enforces the real window with its own clock.
  const t = now;
  const opens = Date.parse(w.opens_at);
  const closes = Date.parse(w.closes_at);
  const state = t < opens ? "not_open" : t >= closes ? "closed" : "open";
  const pct = state === "open" ? ((closes - t) / (closes - opens)) * 100 : 0;

  const fullscreen = () => box.current?.requestFullscreen?.().catch(() => {});
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <Card>
      <CardTitle
        action={
          data && state !== "closed" && (
            <Button variant="outline" icon="external" onClick={fullscreen}>
              Full screen
            </Button>
          )
        }
      >
        Class QR code
      </CardTitle>
      {error && <Alert>{error}</Alert>}
      <div ref={box} className="flex flex-col items-center rounded-2xl bg-white p-4 [&:fullscreen]:justify-center [&:fullscreen]:p-10">
        {state === "closed" ? (
          <div className="py-10 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-50 text-red-600">
              <Icon name="clock" className="h-7 w-7" />
            </span>
            <p className="mt-4 text-lg font-bold text-navy-900">Attendance window closed</p>
            <p role="alert" className="mt-1 text-sm font-medium text-red-600">
              The QR stopped working at {fmtTime(w.closes_at)}. Students who scan now are told to ask you; add latecomers by hand.
            </p>
          </div>
        ) : !data ? (
          <Spinner label="Loading QR…" />
        ) : (
          <>
            <div
              className={`w-full max-w-[22rem] [:fullscreen_&]:max-w-[70vh] [&_svg]:h-auto [&_svg]:w-full ${state === "not_open" ? "opacity-30 blur-[2px]" : ""}`}
              // SVG generated by our own API (simple-qrcode), not user content.
              dangerouslySetInnerHTML={{ __html: data.svg }}
            />
            {state === "open" ? (
              <div className="mt-4 w-full max-w-[22rem] text-center">
                <p className="text-sm font-semibold text-navy-600">Expires in</p>
                <p className={`text-4xl font-extrabold tabular-nums ${closes - t < 60000 ? "text-red-600" : "text-navy-900"}`}>{clock(closes - t)}</p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-navy-100">
                  <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${closes - t < 60000 ? "bg-red-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-2 text-xs text-navy-400">Valid for the first {w.minutes} minutes of class ({fmtTime(w.opens_at)}–{fmtTime(w.closes_at)}).</p>
              </div>
            ) : (
              <div className="mt-4 text-center">
                <p className="text-sm font-semibold text-navy-600">QR opens when class starts, in</p>
                <p className="text-4xl font-extrabold text-navy-900 tabular-nums">{clock(opens - t)}</p>
              </div>
            )}
          </>
        )}
      </div>
      {data && state !== "closed" && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-navy-500">
          {info.location_check ? (
            <span className="inline-flex items-center gap-1"><Icon name="pin" className="h-3.5 w-3.5" /> Location check on</span>
          ) : (
            <span className="inline-flex items-center gap-1"><Icon name="pin" className="h-3.5 w-3.5" /> Location check off</span>
          )}
          <span>·</span>
          <button type="button" onClick={copy} className="font-semibold text-brand-600 hover:text-brand-700">
            {copied ? "Link copied" : "Copy check-in link"}
          </button>
        </div>
      )}
    </Card>
  );
}
