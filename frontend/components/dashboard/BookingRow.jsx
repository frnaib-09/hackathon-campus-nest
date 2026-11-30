import Icon from "../Icon";
import { StatusBadge } from "./ui";
import { BOOKING_TYPE_LABEL, PURPOSE_LABEL } from "@/lib/rooms";
import { fmtRange, fmtDuration } from "@/lib/time";

/** Compact booking summary used in lists. `children` = action buttons. */
export default function BookingRow({ booking: b, showUser, children }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-navy-100 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-bold text-navy-900">{b.title}</p>
          <StatusBadge booking={b} />
          {b.over_declared && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200"
              title="Fewer than half of the expected people came"
            >
              <Icon name="users" className="h-3.5 w-3.5" /> Over-declared
            </span>
          )}
        </div>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-navy-600">
          <Icon name="clock" className="h-4 w-4 shrink-0 text-navy-400" />
          {fmtRange(b.start_at, b.end_at)} <span className="text-navy-400">({fmtDuration(b.start_at, b.end_at)})</span>
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-navy-500">
          <Icon name="pin" className="h-4 w-4 shrink-0 text-navy-400" />
          {b.room ? `${b.room.name} · ${b.room.building}` : "Room"}
          <span className="text-navy-300">•</span>
          {BOOKING_TYPE_LABEL[b.booking_type] ?? "Booking"}
          {b.booking_type !== b.purpose && PURPOSE_LABEL[b.purpose] && <span className="text-navy-400">({PURPOSE_LABEL[b.purpose]})</span>}
          <span className="text-navy-300">•</span>
          {b.actual_attendees != null ? (
            <span className={b.over_declared ? "font-semibold text-red-700" : ""}>
              {b.actual_attendees} of {b.expected_attendees} expected came
            </span>
          ) : (
            <>{b.expected_attendees ?? b.attendees} expected</>
          )}
          {b.actual_attendees == null && b.booking_type === "class" && b.attendance_count != null && b.status === "approved" && (
            <>
              <span className="text-navy-300">•</span>
              {b.attendance_count} checked in
            </>
          )}
        </p>
        {(b.teacher || b.batch) && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-navy-500">
            <Icon name="users" className="h-4 w-4 shrink-0 text-navy-400" />
            {b.teacher && <>Class of {b.teacher.name}</>}
            {b.teacher && b.batch && <span className="text-navy-300">•</span>}
            {b.batch && (
              <span className="rounded-md bg-brand-50 px-1.5 py-0.5 text-xs font-semibold text-brand-700">Batch {b.batch}</span>
            )}
          </p>
        )}
        {showUser && b.user && (
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-navy-500">
            <Icon name="user" className="h-4 w-4 shrink-0 text-navy-400" />
            {b.user.name} · <span className="capitalize">{b.user.role}</span> · {b.user.university_id}
          </p>
        )}
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
    </div>
  );
}
