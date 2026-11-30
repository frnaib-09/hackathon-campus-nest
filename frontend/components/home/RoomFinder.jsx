"use client";

import { use, useEffect, useLayoutEffect, useRef, useState } from "react";
import { browser } from "react-dom";
import Link from "next/link";
import Icon from "../Icon";
import { useAuth } from "../auth/AuthProvider";
import { FEATURES, FEATURE_LABEL } from "@/lib/rooms";
import { combine, defaultSlot, fmtDuration, toDateInput, toTimeInput } from "@/lib/time";
import { useLoad } from "@/lib/useLoad";

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-navy-200 bg-white px-3.5 py-3 text-[15px] font-medium text-navy-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15";

// FLIP: when the result list re-sorts or re-filters, cards slide from their old spot to the new one
// instead of jumping. Uses offsetLeft/Top (not affected by hover transforms) and the Web Animations API.
function useFlip(deps) {
  const nodes = useRef(new Map());
  const last = useRef(new Map());

  useEffect(() => {
    const reset = () => last.current.clear();
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, []);

  useLayoutEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map();
    nodes.current.forEach((el, id) => {
      const pos = { x: el.offsetLeft, y: el.offsetTop };
      next.set(id, pos);
      const prev = last.current.get(id);
      if (!prev || reduce) return;
      const dx = prev.x - pos.x;
      const dy = prev.y - pos.y;
      if (dx || dy) {
        el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
          duration: 450,
          easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
        });
      }
    });
    last.current = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return (id) => (el) => {
    if (el) nodes.current.set(id, el);
    else nodes.current.delete(id);
  };
}

/** Live room search on the home page. Reads real rooms and bookings from the API. */
export default function RoomFinder() {
  const { user } = useAuth();
  // Default date/time come from the viewer's clock and time zone, so this renders only in the browser.
  use(browser("Default times use the viewer's local clock."));
  const [form, setForm] = useState(() => {
    const { start: s, end: e } = defaultSlot(30, 60);
    return {
      date: toDateInput(s),
      start: toTimeInput(s),
      end: toTimeInput(e),
      people: "",
      building: "",
      type: "",
      features: [],
    };
  });

  const start = form && combine(form.date, form.start);
  const end = form && combine(form.date, form.end);
  const validTime = start && end && end > start;
  const people = Number(form?.people) || 0;

  const { data, error, loading } = useLoad("/rooms", {
    min_capacity: people || undefined,
    building: form.building || undefined,
    type: form.type || undefined,
    features: form.features.length ? form.features : undefined,
    start: validTime ? start.toISOString() : undefined,
    end: validTime ? end.toISOString() : undefined,
  });

  const rooms = data?.data ?? [];
  const freeCount = rooms.filter((r) => r.available).length;
  const flipRef = useFlip([rooms.map((r) => r.id).join(",")]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggleNeed = (id) =>
    setForm((f) => ({ ...f, features: f.features.includes(id) ? f.features.filter((n) => n !== id) : [...f.features, id] }));

  const bookHref = (room) => {
    const q = new URLSearchParams({ room: room.id, date: form.date, start: form.start, end: form.end, ...(people ? { people } : {}) });
    const target = `/dashboard/book?${q}`;
    return user ? target : `/student/login?next=${encodeURIComponent(target)}`;
  };

  return (
    <div>
      {/* filter bar */}
      <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-[0_20px_60px_-25px_rgb(0_32_72/0.3)] sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <label className="text-sm font-semibold text-navy-700">
            <span className="flex items-center gap-1.5"><Icon name="calendar" className="h-4 w-4 text-brand-500" /> Date</span>
            <input type="date" className={fieldClass} value={form.date} min={toDateInput(new Date())} onChange={set("date")} />
          </label>
          <label className="text-sm font-semibold text-navy-700">
            <span className="flex items-center gap-1.5"><Icon name="clock" className="h-4 w-4 text-brand-500" /> From</span>
            <input type="time" className={fieldClass} value={form.start} step={300} onChange={set("start")} />
          </label>
          <label className="text-sm font-semibold text-navy-700">
            <span className="flex items-center gap-1.5"><Icon name="clock" className="h-4 w-4 text-brand-500" /> To</span>
            <input type="time" className={fieldClass} value={form.end} step={300} onChange={set("end")} />
          </label>
          <label className="text-sm font-semibold text-navy-700">
            <span className="flex items-center gap-1.5"><Icon name="users" className="h-4 w-4 text-brand-500" /> People</span>
            <input type="number" min={1} inputMode="numeric" placeholder="Any size" className={fieldClass} value={form.people} onChange={set("people")} />
          </label>
          <label className="text-sm font-semibold text-navy-700">
            <span className="flex items-center gap-1.5"><Icon name="pin" className="h-4 w-4 text-brand-500" /> Building</span>
            <select className={fieldClass} value={form.building} onChange={set("building")}>
              <option value="">All buildings</option>
              {(data?.meta?.buildings ?? []).map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-navy-700">
            <span className="flex items-center gap-1.5"><Icon name="building" className="h-4 w-4 text-brand-500" /> Room type</span>
            <select className={fieldClass} value={form.type} onChange={set("type")}>
              <option value="">All types</option>
              {(data?.meta?.types ?? []).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm font-semibold text-navy-700">We need:</span>
          {FEATURES.map((f) => {
            const active = form.features.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleNeed(f.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                  active ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-700 hover:border-navy-400"
                }`}
              >
                {active && <Icon name="check" className="h-3.5 w-3.5" />}
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* results */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-2">
        <p className="text-navy-600" aria-live="polite">
          {validTime ? (
            <>
              <span className="text-lg font-bold text-navy-900">{freeCount}</span> of {rooms.length} rooms free
              {people > 0 && <> for {people} people</>} · {fmtDuration(start, end)}
            </>
          ) : (
            <span role="alert" className="font-medium text-red-600">Pick an end time after the start time to check availability.</span>
          )}
        </p>
        <p className="flex items-center gap-1.5 text-xs text-navy-400">
          {loading && <span className="h-3 w-3 animate-spin rounded-full border-2 border-navy-200 border-t-brand-500" />}
          Live availability
        </p>
      </div>

      {error ? (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-red-700">{error}</div>
      ) : data && rooms.length === 0 ? (
        <div className="mt-4 animate-enter rounded-2xl border-2 border-dashed border-navy-200 p-10 text-center text-navy-500">
          No rooms match {people ? `${people} people with ` : ""}those filters. Try removing a requirement.
        </div>
      ) : (
        <ul className="relative mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => {
            const free = room.available !== false;
            return (
              <li
                key={room.id}
                ref={flipRef(room.id)}
                className={`flex animate-enter flex-col rounded-2xl border bg-white p-5 transition-all duration-300 ${
                  free
                    ? "border-navy-100 hover:-translate-y-1 hover:border-navy-200 hover:shadow-[0_16px_40px_-16px_rgb(0_32_72/0.3)]"
                    : "border-navy-100 bg-navy-50/60"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className={`text-lg font-bold ${free ? "text-navy-900" : "text-navy-400"}`}>{room.name}</p>
                    <p className="text-sm text-navy-500">{room.type}</p>
                  </div>
                  {validTime && (
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${free ? "bg-emerald-50 text-emerald-700" : "bg-navy-100 text-navy-500"}`}>
                      {free ? "Free" : "Booked"}
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-1.5 text-sm text-navy-600">
                  <p className="flex items-center gap-2"><Icon name="pin" className="h-4 w-4 text-navy-400" /> {room.building}, floor {room.floor}</p>
                  <p className="flex items-center gap-2"><Icon name="users" className="h-4 w-4 text-navy-400" /> {room.capacity} seats</p>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {room.features.map((f) => (
                    <span key={f} className="rounded-md bg-navy-50 px-2 py-0.5 text-xs font-medium text-navy-600">
                      {FEATURE_LABEL[f] ?? f}
                    </span>
                  ))}
                </div>

                <div className="mt-auto pt-5">
                  {!validTime || !free ? (
                    <p className="rounded-xl bg-navy-100/70 py-2.5 text-center text-sm font-medium text-navy-500">
                      {validTime ? "Not available at this time" : "Choose a time"}
                    </p>
                  ) : user?.role === "admin" ? (
                    <Link href="/dashboard/rooms" className="block w-full rounded-xl border border-navy-200 py-2.5 text-center text-sm font-semibold text-navy-700 transition hover:border-navy-400">
                      Manage room
                    </Link>
                  ) : (
                    <Link href={bookHref(room)} className="block w-full rounded-xl bg-brand-500 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-brand-600">
                      {user ? "Book this room" : "Sign in to book"}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
