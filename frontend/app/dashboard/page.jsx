"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import { useAuth } from "@/components/auth/AuthProvider";
import BookingRow from "@/components/dashboard/BookingRow";
import AttendanceReport from "@/components/dashboard/AttendanceReport";
import ImpactPanel from "@/components/dashboard/ImpactPanel";
import { Alert, Button, Card, CardTitle, Empty, PageHeader, Spinner, StatTile, StatusBadge } from "@/components/dashboard/ui";
import { useLoad } from "@/lib/useLoad";
import { fmtDateTime, fmtRange, fromNow } from "@/lib/time";

export default function OverviewPage() {
  const { user } = useAuth();
  const { data, error, loading } = useLoad("/dashboard");

  const greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  })();

  return (
    <div className="space-y-8">
      <PageHeader
        title={`${greeting}, ${user.name.split(" ")[0]}`}
        text={
          user.role === "admin"
            ? "Review booking requests and keep every room running."
            : "Your bookings at a glance. Book any room for any time you need."
        }
      >
        {user.role !== "admin" && (
          <Button href="/dashboard/book" icon="plus">
            Book a room
          </Button>
        )}
        {user.role === "admin" && (
          <Button href="/dashboard/bookings" icon="list">
            Review requests
          </Button>
        )}
      </PageHeader>

      {error && <Alert>{error}</Alert>}
      {loading && !data && <Spinner />}
      {data && (user.role === "admin" ? <AdminOverview data={data} /> : <MemberOverview data={data} role={user.role} />)}
    </div>
  );
}

function MemberOverview({ data, role }) {
  const s = data.stats;
  return (
    <>
      <AttendanceReport />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Upcoming (approved)" value={s.upcoming} icon="calendar" accent="green" />
        <StatTile label="Waiting for approval" value={s.pending} icon="clock" accent="amber" />
        {role === "teacher" ? (
          <StatTile label="Booked for my classes" value={s.class_requests} icon="list" hint="By students, upcoming" />
        ) : (
          <StatTile label="All bookings" value={s.total} icon="list" />
        )}
        {role === "student" ? (
          <StatTile label="Class check-ins" value={s.check_ins} icon="qr" accent="brand" />
        ) : (
          <StatTile label="Student check-ins" value={s.students_checked_in} icon="users" accent="brand" />
        )}
      </div>

      {role === "teacher" && data.live?.length > 0 && (
        <Card className="border-brand-200 bg-brand-50/40">
          <CardTitle>
            <span className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping-soft rounded-full bg-brand-500" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-500" />
              </span>
              Happening now
            </span>
          </CardTitle>
          <div className="space-y-3">
            {data.live.map((b) => (
              <BookingRow key={b.id} booking={b}>
                <Button href={`/dashboard/attendance?booking=${b.id}`} icon="users">
                  Take attendance
                </Button>
              </BookingRow>
            ))}
          </div>
        </Card>
      )}

      {role === "teacher" && data.assigned?.length > 0 && (
        <Card>
          <CardTitle action={<Link href="/dashboard/bookings?tab=classes" className="text-sm font-semibold text-brand-600">See all</Link>}>
            Booked for your classes
          </CardTitle>
          <div className="space-y-3">
            {data.assigned.map((b) => (
              <BookingRow key={b.id} booking={b} showUser />
            ))}
          </div>
        </Card>
      )}

      {role === "student" && data.batch_upcoming?.length > 0 && (
        <Card>
          <CardTitle>Your batch ({data.batch}) has booked</CardTitle>
          <div className="space-y-3">
            {data.batch_upcoming.map((b) => (
              <BookingRow key={b.id} booking={b} showUser />
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardTitle action={<Link href="/dashboard/bookings" className="text-sm font-semibold text-brand-600">See all</Link>}>
            Coming up
          </CardTitle>
          {data.upcoming.length === 0 ? (
            <Empty title="Nothing booked yet" text="Pick a time and the number of people, and we'll show the rooms that fit.">
              <Button href="/dashboard/book" icon="plus">Book a room</Button>
            </Empty>
          ) : (
            <div className="space-y-3">
              {data.upcoming.map((b) => (
                <BookingRow key={b.id} booking={b} />
              ))}
            </div>
          )}
        </Card>

        <Card>
          {role === "student" ? (
            <>
              <CardTitle action={<Link href="/dashboard/attendance" className="text-sm font-semibold text-brand-600">Scan QR</Link>}>
                Recent check-ins
              </CardTitle>
              {data.recent_check_ins.length === 0 ? (
                <p className="text-sm text-navy-500">Scan the QR code on a classroom door to check in to your class.</p>
              ) : (
                <ul className="space-y-3">
                  {data.recent_check_ins.map((a) => (
                    <li key={a.id} className="flex items-start gap-3">
                      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
                        <Icon name="check" className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 text-sm">
                        <p className="truncate font-semibold text-navy-900">{a.booking?.title}</p>
                        <p className="text-navy-500">
                          {a.booking?.room?.name} · {fmtDateTime(a.checked_in_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              <CardTitle>Recent requests</CardTitle>
              <ul className="space-y-3">
                {data.recent.map((b) => (
                  <li key={b.id} className="flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-navy-900">{b.title}</p>
                      <p className="text-navy-500">{b.room?.name} · sent {fromNow(b.created_at)}</p>
                    </div>
                    <StatusBadge booking={b} />
                  </li>
                ))}
                {data.recent.length === 0 && <p className="text-sm text-navy-500">No requests yet.</p>}
              </ul>
            </>
          )}
        </Card>
      </div>
    </>
  );
}

const STATUS_ROWS = [
  ["pending", "Pending"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["cancelled", "Cancelled"],
];

function AdminOverview({ data }) {
  const s = data.stats;
  const total = Object.values(data.by_status).reduce((a, b) => a + b, 0) || 1;
  return (
    <>
      {s.pending_registrations > 0 && (
        <Alert tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-semibold">
              <Icon name="users" className="h-4 w-4" />
              {s.pending_registrations} new {s.pending_registrations === 1 ? "sign-up is" : "sign-ups are"} waiting for your approval.
            </span>
            <Button variant="dark" href="/dashboard/users?approval=pending">
              Review accounts
            </Button>
          </div>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Waiting for review" value={s.pending} icon="clock" accent="amber" hint="Upcoming pending requests" />
        <StatTile label="Approved today" value={s.today} icon="calendar" accent="green" hint={`${s.live} running right now`} />
        <StatTile label="Rooms" value={s.rooms} icon="building" hint={`${s.active_rooms} open · ${s.rooms - s.active_rooms} closed`} />
        <StatTile label="People" value={s.students + s.teachers} icon="users" accent="brand" hint={`${s.students} students · ${s.teachers} teachers`} />
      </div>

      <ImpactPanel impact={data.impact} />

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardTitle action={<Link href="/dashboard/bookings" className="text-sm font-semibold text-brand-600">Open queue</Link>}>
            Needs your review
          </CardTitle>
          {data.pending_queue.length === 0 ? (
            <Empty icon="check" title="All caught up" text="There are no booking requests waiting." />
          ) : (
            <ul className="divide-y divide-navy-100">
              {data.pending_queue.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-semibold text-navy-900">{b.title}</p>
                    <p className="text-navy-500">
                      {b.room?.name} · {fmtRange(b.start_at, b.end_at)}
                    </p>
                    <p className="text-navy-400">
                      {b.user?.name} ({b.user?.role})
                    </p>
                  </div>
                  <Button variant="outline" href={`/dashboard/bookings?focus=${b.id}`} className="shrink-0">
                    Review
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardTitle>Bookings by status</CardTitle>
            <dl className="space-y-3">
              {STATUS_ROWS.map(([key, label]) => (
                <div key={key}>
                  <div className="flex justify-between text-sm">
                    <dt className="text-navy-600">{label}</dt>
                    <dd className="font-semibold text-navy-900 tabular-nums">{data.by_status[key]}</dd>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-navy-50">
                    <div className="h-full rounded-full bg-navy-700" style={{ width: `${(data.by_status[key] / total) * 100}%` }} />
                  </div>
                </div>
              ))}
            </dl>
          </Card>
          <Card>
            <CardTitle>Most booked rooms</CardTitle>
            <ol className="space-y-2 text-sm">
              {data.top_rooms.map((r, i) => (
                <li key={r.id} className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="w-5 text-navy-400 tabular-nums">{i + 1}.</span>
                    <span className="truncate font-medium text-navy-900">{r.name}</span>
                    <span className="text-navy-400">{r.code}</span>
                  </span>
                  <span className="font-semibold text-navy-900 tabular-nums">{r.bookings}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
