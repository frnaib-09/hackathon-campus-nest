"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import Icon from "@/components/Icon";
import { useAuth } from "@/components/auth/AuthProvider";
import { RoleGate } from "@/components/dashboard/DashboardShell";
import QrModal from "@/components/dashboard/QrModal";
import { tokenFrom } from "@/components/dashboard/QrScanner";
import { Alert, Button, Card, CardTitle, Empty, Field, PageHeader, Spinner, StatusBadge, inputClass } from "@/components/dashboard/ui";
import { api, readApiError } from "@/lib/api";
import { fmtDateTime, fmtRange, fmtTime } from "@/lib/time";
import { useLoad } from "@/lib/useLoad";
import { NO_SHOW_MINUTES } from "@/lib/rooms";

/** Current time, refreshed every 30 s (keeps render pure). */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const QrScanner = dynamic(() => import("@/components/dashboard/QrScanner"), { ssr: false });

export default function AttendancePage() {
  const { user } = useAuth();
  return (
    <RoleGate roles={["student", "teacher"]}>
      {user.role === "student" ? <StudentCheckIn /> : <TeacherAttendance />}
    </RoleGate>
  );
}

/* ───────────── student ───────────── */

function StudentCheckIn() {
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null); // { tone, text }
  const [busy, setBusy] = useState(false);
  const history = useLoad("/attendance/mine");

  async function checkIn(raw) {
    const digits = String(raw).replace(/\s+/g, "");
    const isCode = /^\d{6}$/.test(digits);
    const token = isCode ? null : tokenFrom(raw);
    if (!isCode && !token) {
      setResult({ tone: "error", text: "Enter the 6-digit code shown under the QR, or scan the QR code." });
      return;
    }
    setBusy(true);
    try {
      const { data } = isCode
        ? await api.post("/attendance/check-in-code", { code: digits })
        : await api.post("/attendance/check-in", { token });
      setResult({ tone: data.already ? "info" : "success", text: `${data.message} (${data.booking.room?.name}, ${fmtTime(data.booking.start_at)}–${fmtTime(data.booking.end_at)})` });
      setScanning(false);
      setCode("");
      history.reload();
    } catch (err) {
      const { message, fields } = readApiError(err);
      setResult({ tone: "error", text: fields.token || fields.code || message });
    } finally {
      setBusy(false);
    }
  }

  const items = history.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Check in to class" text="Scan the QR code on the classroom door when your class starts. Your teacher sees you on their attendance list right away." />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <Card>
          <CardTitle>Scan room QR</CardTitle>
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
            <p className="mt-0.5 text-xs text-navy-500">It&apos;s shown under the QR on your teacher&apos;s screen and changes every 5 minutes.</p>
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
        </Card>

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
                      Checked in {fmtDateTime(a.checked_in_at)} {a.method === "manual" ? "· marked by teacher" : a.method === "code" ? "· with code" : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ───────────── teacher ───────────── */

function TeacherAttendance() {
  const params = useSearchParams();
  const router = useRouter();
  const selected = Number(params.get("booking")) || null;
  const sessions = useLoad("/bookings", { status: "approved", scope: "teaching" });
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
        text={`Show the room's QR code at the start of class. Students who scan it appear here instantly. If nobody checks in within ${NO_SHOW_MINUTES} minutes of the start, the booking is cancelled automatically.`}
      />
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
  const [showQr, setShowQr] = useState(false);
  const { data, error, loading, reload } = useLoad(`/bookings/${bookingId}/attendance`);
  const [studentId, setStudentId] = useState("");
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const booking = data?.booking;
  const items = data?.data ?? [];
  const now = useNow();
  const isLive = booking && new Date(booking.start_at) - 15 * 60000 <= now && new Date(booking.end_at) > now;

  // While the class is running, refresh every 10 s so new scans appear.
  useEffect(() => {
    if (!isLive) return;
    const t = setInterval(reload, 10000);
    return () => clearInterval(t);
  }, [isLive, reload]);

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

  async function remove(a) {
    if (!confirm(`Remove ${a.student.name} from this attendance list?`)) return;
    try {
      await api.delete(`/attendance/${a.id}`);
      reload();
    } catch (err) {
      alert(readApiError(err).message);
    }
  }

  function exportCsv() {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Student ID", "Name", "Email", "Department", "Checked in", "Method"], ...items.map((a) => [a.student.university_id, a.student.name, a.student.email, a.student.department, new Date(a.checked_in_at).toLocaleString(), a.method])];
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
      {loading && !data && <Spinner />}
      {booking && (
        <>
          <PageHeader
            title={booking.title}
            text={`${booking.room?.name} · ${fmtRange(booking.start_at, booking.end_at)}${booking.batch ? ` · Batch ${booking.batch} (booked by ${booking.user?.name})` : ""}`}
          >
            <StatusBadge booking={booking} />
            {isLive && (
              <Button icon="qr" onClick={() => setShowQr(true)}>
                Show QR &amp; code
              </Button>
            )}
          </PageHeader>
          <QrModal key={showQr ? booking.room?.id : "closed"} room={showQr ? booking.room : null} onClose={() => setShowQr(false)} />
          {isLive && (
            <Alert tone="info">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 animate-ping-soft rounded-full bg-brand-500" />
                Class is running. Students can scan the QR code for {booking.room?.name} now; this list refreshes every 10 seconds.
                {items.length === 0 && ` If nobody checks in within ${NO_SHOW_MINUTES} minutes of the start, the booking is cancelled.`}
              </span>
            </Alert>
          )}
          <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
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
                <Empty icon="users" title="Nobody has checked in yet" text="Students appear here as soon as they scan the room's QR code." />
              ) : (
                <ul className="divide-y divide-navy-100">
                  {items.map((a, i) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-6 text-right text-sm text-navy-400 tabular-nums">{i + 1}</span>
                        <div className="min-w-0 text-sm">
                          <p className="truncate font-semibold text-navy-900">{a.student.name}</p>
                          <p className="text-navy-500">
                            {a.student.university_id} · {fmtTime(a.checked_in_at)} · {METHOD_LABEL[a.method] ?? a.method}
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
            <Card className="h-fit">
              <CardTitle>Add a student by hand</CardTitle>
              <form onSubmit={add} className="space-y-3">
                <Field label="Student ID" error={formError}>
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
              <p className="mt-4 text-xs text-navy-400">For students without a phone. QR code: Rooms &amp; QR codes → {booking.room?.code}.</p>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
