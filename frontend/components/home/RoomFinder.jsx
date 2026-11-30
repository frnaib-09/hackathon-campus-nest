"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Icon from "../Icon";
import { BUILDINGS, FEATURES, ROOMS, TIME_SLOTS } from "@/lib/rooms";

const CAPACITIES = [
  { value: 0, label: "Any size" },
  { value: 10, label: "10+ people" },
  { value: 30, label: "30+ people" },
  { value: 60, label: "60+ people" },
  { value: 100, label: "100+ people" },
];

const FEATURE_LABEL = Object.fromEntries(FEATURES.map((f) => [f.id, f.label]));

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-navy-200 bg-white px-3.5 py-3 text-[15px] font-medium text-navy-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15";

// FLIP: when the result list re-sorts or re-filters, cards slide from their old spot to the new one
// instead of jumping. Uses offsetLeft/Top (not affected by hover transforms) and the Web Animations API,
// so no inline styles are left behind.
function useFlip(deps) {
  const nodes = useRef(new Map());
  const last = useRef(new Map());

  useEffect(() => {
    // Layout changes on resize aren't renders; forget old positions so we don't animate a stale delta.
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

export default function RoomFinder() {
  const [slot, setSlot] = useState(TIME_SLOTS[1].id);
  const [building, setBuilding] = useState("all");
  const [minCapacity, setMinCapacity] = useState(0);
  const [needs, setNeeds] = useState([]);
  // Demo only: reservations live in memory until the backend exists.
  const [reserved, setReserved] = useState({});

  const toggleNeed = (id) =>
    setNeeds((prev) => (prev.includes(id) ? prev.filter((n) => n !== id) : [...prev, id]));

  const key = (room) => `${room.id}-${slot}`;
  const isMine = (room) => Boolean(reserved[key(room)]);
  const isFree = (room) => !room.booked.includes(slot) && !isMine(room);
  const rank = (room) => (isMine(room) ? 2 : isFree(room) ? 1 : 0);

  const results = ROOMS.filter(
    (r) =>
      (building === "all" || r.building === building) &&
      r.capacity >= minCapacity &&
      needs.every((n) => r.features.includes(n)),
  ).sort((a, b) => rank(b) - rank(a));

  const freeCount = results.filter(isFree).length;
  const flipRef = useFlip([results.map((r) => r.id).join(","), reserved]);

  return (
    <div>
      {/* filter bar */}
      <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-[0_20px_60px_-25px_rgb(0_32_72/0.3)] sm:p-6">
        <div className="grid gap-4 md:grid-cols-3">
          <label className="text-sm font-semibold text-navy-700">
            <span className="flex items-center gap-1.5"><Icon name="clock" className="h-4 w-4 text-brand-500" /> Time today</span>
            <select className={fieldClass} value={slot} onChange={(e) => setSlot(e.target.value)}>
              {TIME_SLOTS.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-navy-700">
            <span className="flex items-center gap-1.5"><Icon name="pin" className="h-4 w-4 text-brand-500" /> Building</span>
            <select className={fieldClass} value={building} onChange={(e) => setBuilding(e.target.value)}>
              <option value="all">All buildings</option>
              {BUILDINGS.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-navy-700">
            <span className="flex items-center gap-1.5"><Icon name="users" className="h-4 w-4 text-brand-500" /> Group size</span>
            <select className={fieldClass} value={minCapacity} onChange={(e) => setMinCapacity(Number(e.target.value))}>
              {CAPACITIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm font-semibold text-navy-700">I need:</span>
          {FEATURES.map((f) => {
            const active = needs.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleNeed(f.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                  active
                    ? "border-navy-900 bg-navy-900 text-white"
                    : "border-navy-200 bg-white text-navy-700 hover:border-navy-400"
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
      <div className="mt-8 flex items-center justify-between">
        <p className="text-navy-600" aria-live="polite">
          <span className="text-lg font-bold text-navy-900">{freeCount}</span> of {results.length} rooms free
        </p>
        <p className="text-xs text-navy-400">Sample data · bookings aren&apos;t saved yet</p>
      </div>

      {results.length === 0 ? (
        <div className="mt-4 animate-enter rounded-2xl border-2 border-dashed border-navy-200 p-10 text-center text-navy-500">
          No rooms match those filters. Try removing a requirement.
        </div>
      ) : (
        <ul className="relative mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((room) => {
            const free = isFree(room);
            const mine = isMine(room);
            return (
              <li
                key={room.id}
                ref={flipRef(room.id)}
                className={`flex animate-enter flex-col rounded-2xl border bg-white p-5 transition-all duration-300 ${
                  mine
                    ? "border-brand-500 ring-4 ring-brand-500/15"
                    : free
                      ? "border-navy-100 hover:-translate-y-1 hover:border-navy-200 hover:shadow-[0_16px_40px_-16px_rgb(0_32_72/0.3)]"
                      : "border-navy-100 bg-navy-50/60"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className={`text-lg font-bold transition-colors duration-300 ${free || mine ? "text-navy-900" : "text-navy-400"}`}>{room.name}</p>
                    <p className="text-sm text-navy-500">{room.type}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors duration-300 ${
                      mine ? "bg-brand-100 text-brand-700" : free ? "bg-emerald-50 text-emerald-700" : "bg-navy-100 text-navy-500"
                    }`}
                  >
                    {mine ? "Yours" : free ? "Free" : "Booked"}
                  </span>
                </div>

                <div className="mt-4 space-y-1.5 text-sm text-navy-600">
                  <p className="flex items-center gap-2"><Icon name="pin" className="h-4 w-4 text-navy-400" /> {room.building}, floor {room.floor}</p>
                  <p className="flex items-center gap-2"><Icon name="users" className="h-4 w-4 text-navy-400" /> {room.capacity} seats</p>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {room.features.map((f) => (
                    <span key={f} className="rounded-md bg-navy-50 px-2 py-0.5 text-xs font-medium text-navy-600">
                      {FEATURE_LABEL[f]}
                    </span>
                  ))}
                </div>

                <div className="mt-auto pt-5">
                  {mine ? (
                    <button
                      type="button"
                      onClick={() => setReserved((r) => ({ ...r, [key(room)]: false }))}
                      className="w-full animate-enter rounded-xl border border-brand-300 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-brand-50"
                    >
                      Cancel booking
                    </button>
                  ) : free ? (
                    <button
                      type="button"
                      onClick={() => setReserved((r) => ({ ...r, [key(room)]: true }))}
                      className="w-full animate-enter rounded-xl bg-brand-500 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-600"
                    >
                      Book this room
                    </button>
                  ) : (
                    <p className="rounded-xl bg-navy-100/70 py-2.5 text-center text-sm font-medium text-navy-500">
                      Not available at this time
                    </p>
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
