"use client";

import { useState } from "react";
import Icon from "../Icon";
import { Alert, Button, inputClass } from "./ui";
import { api, readApiError } from "@/lib/api";
import { BOOKING_TYPE_LABEL } from "@/lib/rooms";
import { fmtRange } from "@/lib/time";
import { useLoad } from "@/lib/useLoad";

/**
 * After a meeting / club event / other booking ends, its organizer is asked how many people came.
 * Shown at the top of the Overview and My bookings pages until answered. Classes are counted from QR check-ins.
 */
export default function AttendanceReport({ onSaved }) {
  const { data, reload } = useLoad("/bookings/needs-report");
  const [result, setResult] = useState(null); // { tone, text }
  const items = data?.data ?? [];

  if (items.length === 0 && !result) return null;

  return (
    <div className="space-y-3">
      {result && <Alert tone={result.tone}>{result.text}</Alert>}
      {items.map((b) => (
        <ReportRow
          key={b.id}
          booking={b}
          onDone={(r) => {
            setResult(r);
            reload();
            onSaved?.();
          }}
        />
      ))}
    </div>
  );
}

function ReportRow({ booking: b, onDone }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post(`/bookings/${b.id}/actual-attendees`, { actual_attendees: Number(value) });
      onDone({ tone: data.data.over_declared ? "warning" : "success", text: data.message });
    } catch (err) {
      const { message, fields } = readApiError(err);
      setError(fields.actual_attendees || message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="animate-enter rounded-2xl border border-brand-200 bg-brand-50/60 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-bold text-navy-900">
            <Icon name="users" className="h-4 w-4 text-brand-600" />
            How many people actually attended?
          </p>
          <p className="mt-0.5 text-sm text-navy-600">
            {b.title} · {BOOKING_TYPE_LABEL[b.booking_type]} in {b.room?.name} · {fmtRange(b.start_at, b.end_at)} · you expected {b.expected_attendees}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            inputMode="numeric"
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={String(b.expected_attendees)}
            className={`${inputClass} w-28`}
            aria-label={`People who attended ${b.title}`}
            aria-invalid={Boolean(error)}
          />
          <Button type="submit" busy={busy} disabled={value === ""}>
            Save
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}
