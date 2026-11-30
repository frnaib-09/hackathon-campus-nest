"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardTitle, StatTile } from "./ui";

const dayLabel = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

function TrendTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-navy-100 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-navy-900">{dayLabel(d.date)}</p>
      <p className="text-navy-600">
        {d.no_shows} no-show{d.no_shows === 1 ? "" : "s"} released · {d.hours} room-hours
      </p>
    </div>
  );
}

/** Bookers whose bookings were over-declared or no-shows, with the reliability score that costs them. */
function FlaggedUsers({ users }) {
  return (
    <Card>
      <CardTitle>Over-declared &amp; no-shows by person</CardTitle>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="border-b border-navy-100 text-xs font-bold tracking-wide text-navy-500 uppercase">
            <tr>
              <th className="py-2 pr-3">Person</th>
              <th className="py-2 pr-3 text-right">Over-declared</th>
              <th className="py-2 pr-3 text-right">No-shows</th>
              <th className="py-2 text-right">Reliability</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-2.5 pr-3">
                  <p className="font-semibold text-navy-900">{u.name}</p>
                  <p className="text-xs text-navy-500 capitalize">
                    {u.role} · {u.university_id}
                  </p>
                </td>
                <td className="py-2.5 pr-3 text-right font-semibold text-navy-900 tabular-nums">{u.over_declared}</td>
                <td className="py-2.5 pr-3 text-right text-navy-700 tabular-nums">{u.no_shows}</td>
                <td className="py-2.5 text-right">
                  <Reliability score={u.reliability} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** Score 0–100 with a status label (never colour alone). */
export function Reliability({ score }) {
  const level = score >= 80 ? ["Good", "bg-emerald-50 text-emerald-700 ring-emerald-200"] : score >= 50 ? ["Watch", "bg-amber-50 text-amber-800 ring-amber-200"] : ["Poor", "bg-red-50 text-red-700 ring-red-200"];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 tabular-nums ${level[1]}`}>
      {score} · {level[0]}
    </span>
  );
}

/** Admin: what the no-show policy achieved (from /dashboard → impact). */
export default function ImpactPanel({ impact }) {
  if (!impact) return null;
  const trend = impact.trend ?? [];
  const any = trend.some((d) => d.no_shows > 0);
  const rate = impact.started_sessions ? Math.round((impact.checked_in_sessions / impact.started_sessions) * 100) : null;

  return (
    <section aria-labelledby="impact-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="impact-title" className="text-lg font-bold text-navy-900">
          Impact
        </h2>
        <p className="text-sm text-navy-500">Bookings with no check-in {impact.no_show_minutes} min after the start are released.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile label="Total bookings" value={impact.total_bookings} icon="list" hint={rate != null ? `${rate}% of started sessions checked in` : null} />
        <StatTile label="No-shows auto-cancelled" value={impact.no_shows} icon="ghost" accent="amber" hint="Room released for others" />
        <StatTile label="Released to the waitlist" value={impact.released_to_waitlist} icon="users" accent="green" hint={`${impact.waiting} still waiting`} />
        <StatTile label="Room-hours saved" value={impact.room_hours_saved} icon="clock" accent="brand" hint="Total length of released bookings" />
        <StatTile
          label="Average room utilisation"
          value={impact.avg_utilisation != null ? `${impact.avg_utilisation}%` : null}
          icon="chart"
          hint={impact.measured_bookings ? `People who came ÷ seats, over ${impact.measured_bookings} bookings` : "No finished bookings with a count yet"}
        />
        <StatTile
          label="Over-declared bookings"
          value={impact.over_declared}
          icon="users"
          accent="amber"
          hint={`Under ${impact.over_declared_ratio}% of the expected people came`}
        />
      </div>

      {impact.flagged_users?.length > 0 && <FlaggedUsers users={impact.flagged_users} />}

      <Card>
        <CardTitle>No-shows released, last 14 days</CardTitle>
        {any ? (
          <>
            <div className="h-56" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} margin={{ top: 4, right: 4, bottom: 0, left: -24 }} barCategoryGap={6}>
                  <CartesianGrid vertical={false} stroke="var(--color-navy-100)" />
                  <XAxis dataKey="date" tickFormatter={dayLabel} tick={{ fontSize: 11, fill: "var(--color-navy-500)" }} tickLine={false} axisLine={{ stroke: "var(--color-navy-200)" }} interval="preserveStartEnd" minTickGap={16} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-navy-500)" }} tickLine={false} axisLine={false} />
                  <Tooltip content={<TrendTooltip />} cursor={{ fill: "var(--color-navy-50)" }} />
                  <Bar dataKey="no_shows" fill="var(--color-navy-600)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table className="sr-only">
              <caption>No-shows released per day</caption>
              <thead>
                <tr>
                  <th>Day</th>
                  <th>No-shows</th>
                  <th>Room-hours</th>
                </tr>
              </thead>
              <tbody>
                {trend.map((d) => (
                  <tr key={d.date}>
                    <td>{dayLabel(d.date)}</td>
                    <td>{d.no_shows}</td>
                    <td>{d.hours}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className="py-8 text-center text-sm text-navy-500">No bookings have been released in the last 14 days.</p>
        )}
      </Card>
    </section>
  );
}
