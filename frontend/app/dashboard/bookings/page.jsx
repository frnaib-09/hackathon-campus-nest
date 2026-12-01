"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import AttendanceReport from "@/components/dashboard/AttendanceReport";
import BookingRow from "@/components/dashboard/BookingRow";
import { Alert, Button, Empty, Field, Modal, PageHeader, Spinner, StatusBadge, Tabs, inputClass } from "@/components/dashboard/ui";
import { api, readApiError } from "@/lib/api";
import { BOOKING_TYPE_LABEL, PURPOSE_LABEL } from "@/lib/rooms";
import { fmtDateTime, fmtDuration, fmtRange } from "@/lib/time";
import { useLoad } from "@/lib/useLoad";

export default function BookingsPage() {
  const { user } = useAuth();
  // Re-mount when the query changes (e.g. a notification link to ?focus= or ?tab= while already on this page).
  const key = useSearchParams().toString();
  return user.role === "admin" ? <AdminBookings key={key} /> : <MyBookings key={key} />;
}

/* ───────────── student / teacher ───────────── */

const MY_TABS = [
  { value: "upcoming", label: "Upcoming", params: { when: "upcoming" } },
  { value: "pending", label: "Pending", params: { status: "pending" } },
  { value: "past", label: "Past", params: { when: "past" } },
  { value: "all", label: "All", params: {} },
  { value: "waitlist", label: "Waitlist", params: null },
];

// Teachers also get the class bookings that batches made for them.
const TEACHER_TABS = [
  { value: "classes", label: "Booked for my classes", params: { scope: "assigned", when: "upcoming" } },
  ...MY_TABS,
  { value: "classes_all", label: "All class bookings", params: { scope: "assigned" } },
];

function MyBookings() {
  const { user } = useAuth();
  const params = useSearchParams();
  const tabs = user.role === "teacher" ? TEACHER_TABS : MY_TABS;
  const [tab, setTab] = useState(() => (tabs.some((t) => t.value === params.get("tab")) ? params.get("tab") : "upcoming"));
  const [detail, setDetail] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [flash, setFlash] = useState(null);
  const isWaitlist = tab === "waitlist";
  const { data, error, loading, reload } = useLoad(isWaitlist ? null : "/bookings", tabs.find((t) => t.value === tab).params);
  const items = data?.data ?? [];
  const isClassTab = tab.startsWith("classes");
  const [startError, setStartError] = useState(null);
  // Re-checked every 30 s so "Start session" appears when a booking begins.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  // Room check-in by the booker/teacher: stops the no-show auto-cancel.
  async function start(b) {
    setStartError(null);
    try {
      const { data: res } = await api.post(`/bookings/${b.id}/start`);
      setFlash(res.message);
      reload();
    } catch (err) {
      setStartError(readApiError(err).message ?? "Could not start the session.");
    }
  }
  const running = (b) => b.status === "approved" && !b.checked_in_at && new Date(b.start_at) - 15 * 60000 <= now && new Date(b.end_at) > now;
  // Classes: the teacher/booker can start the session. Meetings/events: the organizer must scan the door QR.
  const startable = (b) => running(b) && b.booking_type === "class";
  const mustScan = (b) => running(b) && b.booking_type !== "class" && b.user?.id === user.id;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isClassTab ? "Booked for my classes" : "My bookings"}
        text={
          isClassTab
            ? "Rooms that students booked for your classes. You can see each batch, and cancel a booking if the batch made a mistake."
            : "Every room request you've made. You can cancel a booking any time before it ends."
        }
      >
        <Button href="/dashboard/book" icon="plus">
          Book a room
        </Button>
      </PageHeader>
      <Tabs value={tab} onChange={setTab} options={tabs} />
      {flash && <Alert tone="success">{flash}</Alert>}
      {startError && <Alert>{startError}</Alert>}
      {error && <Alert>{error}</Alert>}
      {!isClassTab && !isWaitlist && <AttendanceReport onSaved={reload} />}
      {isWaitlist ? (
        <WaitlistList />
      ) : loading && !data ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Empty
          title="No bookings here"
          text={isClassTab ? "When a batch books a room for one of your classes, it shows up here." : "Bookings you make will show up in this list."}
        >
          <Button href="/dashboard/book" icon="plus">
            Book a room
          </Button>
        </Empty>
      ) : (
        <div className="space-y-3">
          {items.map((b) => (
            <BookingRow key={b.id} booking={b} showUser={isClassTab}>
              <Button variant="ghost" onClick={() => setDetail(b)}>
                Details
              </Button>
              {user.role === "teacher" && b.status === "approved" && !b.has_ended && (
                <Button variant="outline" icon="qr" href={`/dashboard/attendance?booking=${b.id}`}>
                  QR &amp; attendance
                </Button>
              )}
              {startable(b) && (
                <Button variant="dark" icon="check" onClick={() => start(b)}>
                  Start session
                </Button>
              )}
              {mustScan(b) && (
                <Button variant="dark" icon="qr" href={user.role === "student" ? "/dashboard/attendance" : "/dashboard/attendance?scan=1"}>
                  Scan door QR to check in
                </Button>
              )}
              {b.can_cancel && (
                <Button variant="danger" onClick={() => setCancelling(b)}>
                  Cancel
                </Button>
              )}
            </BookingRow>
          ))}
        </div>
      )}

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title="Booking details" wide>
        {detail && <BookingDetail booking={detail} showUser={detail.user?.id !== user.id} />}
      </Modal>
      <ActionModal
        key={`cancel-${cancelling?.id}`}
        booking={cancelling}
        onClose={() => setCancelling(null)}
        title={cancelling && cancelling.user?.id !== user.id ? `Cancel batch ${cancelling.batch ?? ""}'s booking?` : "Cancel this booking?"}
        url={(b) => `/bookings/${b.id}/cancel`}
        field="reason"
        label={cancelling && cancelling.user?.id !== user.id ? "Reason (shown to the batch)" : "Reason"}
        optional={!cancelling || cancelling.user?.id === user.id}
        confirm="Cancel booking"
        variant="danger"
        onDone={(msg) => {
          setFlash(msg);
          reload();
        }}
      />
    </div>
  );
}

/* ───────────── admin ───────────── */

const ADMIN_TABS = [
  { value: "pending", label: "Pending", params: { status: "pending", when: "upcoming" } },
  { value: "approved", label: "Approved", params: { status: "approved" } },
  { value: "rejected", label: "Rejected", params: { status: "rejected" } },
  { value: "cancelled", label: "Cancelled", params: { status: "cancelled" } },
  { value: "all", label: "All", params: {} },
];

function AdminBookings() {
  const params = useSearchParams();
  const [tab, setTab] = useState("pending");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [action, setAction] = useState(null); // { type, booking }
  const [picked, setPicked] = useState(null);
  const [focusDone, setFocusDone] = useState(false);
  const [flash, setFlash] = useState(null);
  const [page, setPage] = useState(1);

  const { data, error, loading, reload } = useLoad("/admin/bookings", {
    ...ADMIN_TABS.find((t) => t.value === tab).params,
    q: search || undefined,
    page,
  });
  const items = data?.data ?? [];
  const meta = data?.meta;

  // The booking linked from the overview or a notification (?focus=id) opens once, until it's closed.
  // It is fetched on its own, so it opens even when it isn't on the current tab or page.
  const focus = Number(params.get("focus")) || null;
  const focusLoad = useLoad(focus && !focusDone ? "/admin/bookings" : null, { id: focus });
  const focused = focusLoad.data?.data?.find((x) => x.id === focus) ?? null;
  const detail = picked ?? (!focusDone && focus ? items.find((x) => x.id === focus) ?? focused : null);
  const setDetail = (b) => {
    setPicked(b);
    if (!b) setFocusDone(true);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const done = (msg) => {
    setFlash(msg);
    setDetail(null);
    reload();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Booking requests"
        text="Approve or reject requests. Overlapping requests are blocked automatically, so an approved booking never double-books a room."
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={tab}
          onChange={(v) => {
            setTab(v);
            setPage(1);
          }}
          options={ADMIN_TABS}
        />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search title, person, ID or room…"
          className={`${inputClass} max-w-xs`}
          aria-label="Search bookings"
        />
      </div>
      {flash && <Alert tone="success">{flash}</Alert>}
      {error && <Alert>{error}</Alert>}

      {loading && !data ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Empty icon="check" title={tab === "pending" ? "No requests waiting" : "Nothing here"} text="Try another tab or search." />
      ) : (
        <div className="space-y-3">
          {items.map((b) => (
            <BookingRow key={b.id} booking={b} showUser>
              <Button variant="ghost" onClick={() => setDetail(b)}>
                Details
              </Button>
              {b.status === "pending" && !b.has_ended && (
                <>
                  <Button variant="success" icon="check" onClick={() => setAction({ type: "approve", booking: b })}>
                    Approve
                  </Button>
                  <Button variant="danger" icon="x" onClick={() => setAction({ type: "reject", booking: b })}>
                    Reject
                  </Button>
                </>
              )}
              {b.status === "approved" && b.can_cancel && (
                <Button variant="danger" onClick={() => setAction({ type: "cancel", booking: b })}>
                  Cancel
                </Button>
              )}
            </BookingRow>
          ))}
        </div>
      )}

      {meta && meta.last_page > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-navy-500 tabular-nums">
            Page {meta.current_page} of {meta.last_page}
          </span>
          <Button variant="outline" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title="Booking details" wide>
        {detail && (
          <>
            <BookingDetail booking={detail} showUser />
            {detail.status === "pending" && !detail.has_ended && (
              <div className="mt-6 flex justify-end gap-2">
                <Button variant="danger" icon="x" onClick={() => setAction({ type: "reject", booking: detail })}>
                  Reject
                </Button>
                <Button variant="success" icon="check" onClick={() => setAction({ type: "approve", booking: detail })}>
                  Approve
                </Button>
              </div>
            )}
          </>
        )}
      </Modal>

      <ActionModal
        key={`approve-${action?.type === "approve" ? action.booking.id : ""}`}
        booking={action?.type === "approve" ? action.booking : null}
        onClose={() => setAction(null)}
        title="Approve this booking?"
        url={(b) => `/admin/bookings/${b.id}/approve`}
        field="note"
        label="Note to the requester"
        optional
        confirm="Approve"
        variant="success"
        onDone={done}
      />
      <ActionModal
        key={`reject-${action?.type === "reject" ? action.booking.id : ""}`}
        booking={action?.type === "reject" ? action.booking : null}
        onClose={() => setAction(null)}
        title="Reject this booking?"
        url={(b) => `/admin/bookings/${b.id}/reject`}
        field="note"
        label="Reason (sent to the requester)"
        confirm="Reject"
        variant="danger"
        onDone={done}
      />
      <ActionModal
        key={`cancel-${action?.type === "cancel" ? action.booking.id : ""}`}
        booking={action?.type === "cancel" ? action.booking : null}
        onClose={() => setAction(null)}
        title="Cancel an approved booking?"
        url={(b) => `/admin/bookings/${b.id}/cancel`}
        field="reason"
        label="Reason (sent to the requester)"
        confirm="Cancel booking"
        variant="danger"
        onDone={done}
      />
    </div>
  );
}

/* ───────────── shared ───────────── */

function BookingDetail({ booking: b, showUser }) {
  const rows = [
    ["Status", <StatusBadge key="s" booking={b} />],
    ["Room", b.room ? `${b.room.name} (${b.room.code}) · ${b.room.building}, floor ${b.room.floor} · ${b.room.capacity} seats` : "–"],
    ["When", `${fmtRange(b.start_at, b.end_at)} (${fmtDuration(b.start_at, b.end_at)})`],
    showUser && b.user && ["Requested by", `${b.user.name} · ${b.user.role} · ${b.user.university_id} · ${b.user.email}`],
    b.batch && ["Batch", b.batch],
    b.teacher && ["Class of", `${b.teacher.name}${b.teacher.department ? ` · ${b.teacher.department}` : ""}`],
    ["Type", `${BOOKING_TYPE_LABEL[b.booking_type] ?? "–"}${PURPOSE_LABEL[b.purpose] && b.purpose !== b.booking_type ? ` (${PURPOSE_LABEL[b.purpose]})` : ""}`],
    ["Title", b.title],
    ["Reason", b.reason],
    ["Expected attendees", b.expected_attendees ?? b.attendees],
    ["Actual attendees", b.actual_attendees != null ? `${b.actual_attendees}${b.over_declared ? " (over-declared: under half of expected)" : ""}` : b.needs_report ? "Not reported yet" : "–"],
    b.course_code && ["Course", b.course_code],
    b.contact_phone && ["Phone", b.contact_phone],
    ["Requested", fmtDateTime(b.created_at)],
    b.reviewed_at && ["Reviewed", `${fmtDateTime(b.reviewed_at)}${b.reviewed_by ? ` by ${b.reviewed_by}` : ""}`],
    b.admin_note && ["Admin note", b.admin_note],
    b.status === "cancelled" && [
      "Cancelled",
      `${b.cancelled_at ? fmtDateTime(b.cancelled_at) : ""}${b.auto_cancelled ? " · automatically" : b.cancelled_by ? ` by ${b.cancelled_by}` : ""}`,
    ],
    b.cancel_reason && ["Cancel reason", b.cancel_reason],
  ].filter(Boolean);

  return (
    <dl className="divide-y divide-navy-100 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-1 py-2.5 sm:grid-cols-[9rem_1fr]">
          <dt className="font-semibold text-navy-500">{k}</dt>
          <dd className="whitespace-pre-line text-navy-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function ActionModal({ booking, onClose, title, url, field, label, optional, confirm, variant, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [value, setValue] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post(url(booking), { [field]: value.trim() || undefined });
      onDone(data.message);
      onClose();
    } catch (err) {
      const { message, fields } = readApiError(err);
      setError(fields[field] || message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={Boolean(booking)} onClose={onClose} title={title}>
      {booking && (
        <form onSubmit={submit} className="space-y-4">
          <div className="rounded-xl bg-navy-50 p-3 text-sm">
            <p className="font-semibold text-navy-900">{booking.title}</p>
            <p className="text-navy-600">
              {booking.room?.name} · {fmtRange(booking.start_at, booking.end_at)}
            </p>
          </div>
          {error && <Alert>{error}</Alert>}
          <Field label={label} optional={optional} required={!optional}>
            <textarea rows={3} maxLength={500} className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} required={!optional} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Back
            </Button>
            <Button type="submit" variant={variant} busy={busy}>
              {confirm}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/* ───────────── waitlist ───────────── */

const WAITLIST_STATUS = {
  waiting: { label: "Waiting", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  booked: { label: "Room given to you", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  expired: { label: "Expired", className: "bg-navy-50 text-navy-500 ring-navy-200" },
  cancelled: { label: "Left", className: "bg-navy-50 text-navy-500 ring-navy-200" },
};

function WaitlistList() {
  const { data, error, loading, reload } = useLoad("/waitlist");
  const [msg, setMsg] = useState(null);
  const items = data?.data ?? [];

  async function leave(e) {
    try {
      const { data: res } = await api.delete(`/waitlist/${e.id}`);
      setMsg({ tone: "success", text: res.message });
      reload();
    } catch (err) {
      setMsg({ tone: "error", text: readApiError(err).message ?? "Could not leave the waitlist." });
    }
  }

  if (loading && !data) return <Spinner />;
  return (
    <div className="space-y-3">
      {error && <Alert>{error}</Alert>}
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      {items.length === 0 ? (
        <Empty icon="clock" title="You're not waiting for any room" text="When a room you want is booked, choose it on the Book a room page to join its waitlist.">
          <Button href="/dashboard/book" icon="plus">
            Book a room
          </Button>
        </Empty>
      ) : (
        items.map((e) => {
          const st = WAITLIST_STATUS[e.status] ?? WAITLIST_STATUS.waiting;
          return (
            <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-white p-4">
              <div className="min-w-0">
                <p className="font-semibold text-navy-900">{e.title}</p>
                <p className="text-sm text-navy-500">
                  {e.room?.name} · {fmtRange(e.start_at, e.end_at)}
                </p>
                {e.status === "booked" && <p className="mt-1 text-sm text-emerald-700">The earlier booking was a no-show, so the room was booked for you. Check in soon!</p>}
              </div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${st.className}`}>{st.label}</span>
                {e.status === "waiting" && (
                  <Button variant="ghost" onClick={() => leave(e)}>
                    Leave
                  </Button>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
