"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "../Icon";
import { useAuth } from "../auth/AuthProvider";
import { api } from "@/lib/api";
import { fmtRange, fromNow } from "@/lib/time";
import { useLoad } from "@/lib/useLoad";

// Icon + colour per notification kind (see App\Services\Notifier on the backend).
const KIND = {
  booking_requested: { icon: "calendar", className: "text-brand-600" },
  registration_pending: { icon: "user", className: "text-amber-600" },
  class_booked: { icon: "calendar", className: "text-brand-600" },
  booking_approved: { icon: "check", className: "text-emerald-600" },
  account_approved: { icon: "check", className: "text-emerald-600" },
  waitlist_offered: { icon: "check", className: "text-emerald-600" },
  booking_rejected: { icon: "x", className: "text-red-600" },
  booking_cancelled: { icon: "x", className: "text-red-600" },
  booking_auto_cancelled: { icon: "clock", className: "text-red-600" },
  booking_no_show: { icon: "ghost", className: "text-amber-600" },
};

const EMPTY_TEXT = {
  admin: "Nothing yet. New booking requests, sign-ups waiting for approval, cancellations and no-shows show up here.",
  teacher: "Nothing yet. Booking decisions, class bookings made for you and waitlist offers show up here.",
  student: "Nothing yet. Booking decisions, cancellations and waitlist offers show up here.",
};

/** In-app notifications for every role. Polls every 20 s. */
export default function Notifications({ dark = false }) {
  const { user } = useAuth();
  const { data, reload } = useLoad("/notifications");
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const items = data?.data ?? [];
  const unread = data?.unread ?? 0;

  useEffect(() => {
    const t = setInterval(reload, 20000);
    return () => clearInterval(t);
  }, [reload]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      try {
        await api.post("/notifications/read");
      } catch {}
      reload();
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className={`relative grid h-10 w-10 place-items-center rounded-xl transition ${dark ? "text-navy-200 hover:bg-white/10 hover:text-white" : "text-navy-900 hover:bg-navy-50"}`}
      >
        <Icon name="bell" className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute top-12 right-0 z-50 w-[min(22rem,calc(100vw-2rem))] animate-enter overflow-hidden rounded-2xl border border-navy-100 bg-white text-left shadow-2xl lg:right-auto lg:left-0">
          <p className="border-b border-navy-100 px-4 py-3 text-sm font-bold text-navy-900">Notifications</p>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-navy-500">{EMPTY_TEXT[user?.role] ?? EMPTY_TEXT.student}</p>
          ) : (
            <ul className="max-h-96 divide-y divide-navy-100 overflow-y-auto">
              {items.map((n) => {
                const kind = KIND[n.kind] ?? { icon: "bell", className: "text-navy-500" };
                return (
                <li key={n.id}>
                  <Link href={n.link || "/dashboard/bookings"} onClick={() => setOpen(false)} className={`block px-4 py-3 transition hover:bg-navy-50 ${n.read ? "" : "bg-brand-50/50"}`}>
                    <p className="flex items-start gap-2 text-sm font-semibold text-navy-900">
                      <Icon name={kind.icon} className={`mt-0.5 h-4 w-4 shrink-0 ${kind.className}`} />
                      {n.title}
                    </p>
                    <p className="mt-0.5 pl-6 text-sm text-navy-600">{n.message}</p>
                    {n.start_at && <p className="mt-0.5 pl-6 text-xs font-medium text-navy-700">{fmtRange(n.start_at, n.end_at)}</p>}
                    <p className="mt-1 pl-6 text-xs text-navy-400">{fromNow(n.created_at)}</p>
                  </Link>
                </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
