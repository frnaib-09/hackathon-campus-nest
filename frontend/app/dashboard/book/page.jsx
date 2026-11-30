"use client";

import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Icon from "@/components/Icon";
import { useAuth } from "@/components/auth/AuthProvider";
import { RoleGate } from "@/components/dashboard/DashboardShell";
import { Alert, Button, Card, Empty, Field, PageHeader, Spinner, inputClass } from "@/components/dashboard/ui";
import { api, readApiError } from "@/lib/api";
import { FEATURES, FEATURE_LABEL, NO_SHOW_MINUTES, PURPOSES, STATUS } from "@/lib/rooms";
import { combine, defaultSlot, fmtDuration, fmtRange, fmtTime, toDateInput, toTimeInput } from "@/lib/time";
import { useLoad } from "@/lib/useLoad";

export default function BookPage() {
  return (
    <RoleGate roles={["student", "teacher"]}>
      <BookingForm />
    </RoleGate>
  );
}

function BookingForm() {
  const { user } = useAuth();
  const params = useSearchParams();

  // Step 1: when + how many people + needs. Prefilled from the home page finder (?date=&start=&end=&people=&room=).
  const [when, setWhen] = useState(() => {
    const { start: s, end: e } = defaultSlot(60, 90);
    return {
      date: params.get("date") || toDateInput(s),
      start: params.get("start") || toTimeInput(s),
      end: params.get("end") || toTimeInput(e),
      people: params.get("people") || "",
      building: "",
      features: [],
    };
  });
  const [roomId, setRoomId] = useState(params.get("room") ? Number(params.get("room")) : null);
  const [showBusy, setShowBusy] = useState(false);
  const [done, setDone] = useState(null);

  const startAt = combine(when.date, when.start);
  const endAt = combine(when.date, when.end);
  const people = Number(when.people);

  const timeError = !startAt || !endAt
    ? "Pick a date, start and end time."
    : startAt <= new Date()
      ? "The start time has already passed."
      : endAt <= startAt
        ? "The end time must be after the start time."
        : (endAt - startAt) / 60000 < 15
          ? "A booking must be at least 15 minutes."
          : (endAt - startAt) / 3600000 > 12
            ? "A booking can be at most 12 hours."
            : null;
  const peopleError = !when.people ? "Enter how many people will attend." : people < 1 ? "At least 1 person." : null;
  const ready = !timeError && !peopleError;

  const query = ready
    ? {
        min_capacity: people,
        start: startAt.toISOString(),
        end: endAt.toISOString(),
        building: when.building || undefined,
        features: when.features.length ? when.features : undefined,
      }
    : null;
  const rooms = useLoad(ready ? "/rooms" : null, query);
  // Filter options (every building, largest room) must be there before the form is filled in,
  // so load them once on their own instead of waiting for the room search.
  const options = useLoad("/rooms").data?.meta;
  const list = rooms.data?.data ?? [];
  const free = list.filter((r) => r.available);
  const busy = list.filter((r) => !r.available);
  // A chosen room only counts while it still fits the current time and group size.
  // A booked room can be chosen too: that request goes on the waitlist.
  const room = list.find((r) => r.id === roomId);
  const waitlist = Boolean(room && !room.available);

  // Right-sizing (teachers): how many people actually came to their past sessions.
  const usage = useLoad(user.role === "teacher" ? "/bookings/right-size" : null).data;
  const avgPresent = usage?.avg_present ?? 0;
  const suggestPeople = avgPresent ? Math.ceil(avgPresent * 1.2) : 0;
  const oversized = avgPresent > 0 && ((people && people > suggestPeople * 1.5) || (room && room.capacity > avgPresent * 2.5));
  const smaller = oversized && room ? free.filter((r) => r.capacity < room.capacity && r.capacity >= suggestPeople).slice(0, 3) : [];

  const set = (k) => (e) => setWhen((w) => ({ ...w, [k]: e.target.value }));
  const toggleFeature = (id) =>
    setWhen((w) => ({ ...w, features: w.features.includes(id) ? w.features.filter((f) => f !== id) : [...w.features, id] }));

  if (done) return <Success result={done} onAgain={() => { setDone(null); setRoomId(null); }} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Book a room"
        text="Choose any time you need: there are no fixed slots. Tell us how many people are coming and we'll only show rooms big enough for your group."
      />

      {/* step 1 */}
      <Card>
        <StepTitle n={1} title="When, and for how many people?" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Date" required>
            <input type="date" className={inputClass} value={when.date} min={toDateInput(new Date())} onChange={set("date")} required />
          </Field>
          <Field label="Start time" required>
            <input type="time" className={inputClass} value={when.start} onChange={set("start")} step={300} required />
          </Field>
          <Field label="End time" required hint={!timeError && startAt && endAt ? `Duration: ${fmtDuration(startAt, endAt)}` : null}>
            <input type="time" className={inputClass} value={when.end} onChange={set("end")} step={300} required />
          </Field>
          <Field label="Number of people" required hint="Rooms smaller than this are hidden.">
            <input
              type="number"
              min={1}
              max={options?.max_capacity || 1000}
              inputMode="numeric"
              placeholder="e.g. 25"
              className={inputClass}
              value={when.people}
              onChange={set("people")}
              required
            />
          </Field>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-[14rem_1fr]">
          <Field label="Building" optional>
            <select className={inputClass} value={when.building} onChange={set("building")}>
              <option value="">Any building</option>
              {(options?.buildings ?? []).map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </Field>
          <div>
            <p className="text-sm font-semibold text-navy-700">
              Room must have <span className="text-xs font-normal text-navy-400">(optional)</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {FEATURES.map((f) => {
                const on = when.features.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleFeature(f.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                      on ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-700 hover:border-navy-400"
                    }`}
                  >
                    {on && <Icon name="check" className="h-3.5 w-3.5" />}
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {(timeError || peopleError) && (
          <p role="alert" className="mt-4 flex items-center gap-2 text-sm font-medium text-red-600">
            <Icon name="info" className="h-4 w-4" />
            {timeError || peopleError}
          </p>
        )}
      </Card>

      {/* batchmates' bookings: shown before picking a room so the batch doesn't book twice */}
      {ready && user.role === "student" && <BatchNotice user={user} startAt={startAt} endAt={endAt} />}

      {/* rooms that fit */}
      {ready && (
        <Card>
          <StepTitle n={2} title="Pick a room that fits" />
          {rooms.error && <Alert>{rooms.error}</Alert>}
          {rooms.loading && !rooms.data && <Spinner label="Finding rooms…" />}
          {rooms.data && (
            <>
              <p className="mb-4 text-sm text-navy-600" aria-live="polite">
                <span className="font-bold text-navy-900">{free.length}</span> room{free.length === 1 ? "" : "s"} free for{" "}
                <span className="font-semibold">{people} {people === 1 ? "person" : "people"}</span> on {fmtRange(startAt, endAt)}
                {busy.length > 0 && (
                  <>
                    {" · "}
                    <button type="button" className="font-semibold text-brand-600 hover:text-brand-700" onClick={() => setShowBusy((v) => !v)}>
                      {showBusy ? "Hide" : "Show"} {busy.length} booked
                    </button>
                  </>
                )}
              </p>
              {list.length === 0 ? (
                <Empty
                  icon="search"
                  title="No room is big enough"
                  text={`No open room seats ${people} people${when.features.length || when.building ? " with these filters" : ""}. Try fewer people or remove a filter.`}
                />
              ) : free.length === 0 && !showBusy ? (
                <Empty icon="clash" title="Every matching room is booked then" text="Try a different time, or show the booked rooms to join a waitlist: if the booking is a no-show, the room is yours.">
                  <Button variant="outline" onClick={() => setShowBusy(true)}>
                    Show booked rooms
                  </Button>
                </Empty>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[...free, ...(showBusy ? busy : [])].map((r) => (
                    <RoomOption key={r.id} room={r} people={people} selected={r.id === room?.id} onSelect={() => setRoomId(r.id)} />
                  ))}
                </ul>
              )}
              {oversized && (
                <Alert tone="info" className="mt-4">
                  <p className="flex items-center gap-2 font-semibold">
                    <Icon name="chart" className="h-4 w-4" />
                    Right-size tip: your last {usage.sessions} session{usage.sessions === 1 ? "" : "s"} averaged {avgPresent} present
                    {usage.avg_capacity ? ` in rooms of about ${usage.avg_capacity} seats` : ""}.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 font-normal">
                    {smaller.length > 0 ? (
                      <>
                        Smaller free rooms that still fit them:
                        {smaller.map((r) => (
                          <Button key={r.id} variant="outline" className="py-1.5" onClick={() => setRoomId(r.id)}>
                            {r.name} · {r.capacity} seats
                          </Button>
                        ))}
                      </>
                    ) : (
                      people > suggestPeople && (
                        <>
                          Plan for about {suggestPeople} people to see smaller rooms and leave big halls free.
                          <Button variant="outline" className="py-1.5" onClick={() => setWhen((w) => ({ ...w, people: String(suggestPeople) }))}>
                            Use {suggestPeople} people
                          </Button>
                        </>
                      )
                    )}
                  </div>
                </Alert>
              )}
            </>
          )}
        </Card>
      )}

      {/* details */}
      {ready && room && (
        <DetailsForm
          key={`${room.id}-${waitlist}`}
          waitlist={waitlist}
          user={user}
          room={room}
          people={people}
          startAt={startAt}
          endAt={endAt}
          date={when.date}
          onDone={setDone}
          onConflict={rooms.reload}
        />
      )}
    </div>
  );
}

function StepTitle({ n, title }) {
  return (
    <h2 className="mb-5 flex items-center gap-3 text-lg font-bold text-navy-900">
      <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-500 text-sm text-white">{n}</span>
      {title}
    </h2>
  );
}

function RoomOption({ room, people, selected, onSelect }) {
  const fill = Math.min(100, Math.round((people / room.capacity) * 100));
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className={`flex h-full w-full flex-col rounded-xl border p-4 text-left transition ${
          selected
            ? "border-brand-500 ring-4 ring-brand-500/15"
            : room.available
              ? "border-navy-100 hover:-translate-y-0.5 hover:border-navy-300 hover:shadow-md"
              : "border-navy-100 bg-navy-50/70 hover:border-navy-300"
        }`}
      >
        <div className="flex w-full items-start justify-between gap-2">
          <div>
            <p className="font-bold text-navy-900">{room.name}</p>
            <p className="text-sm text-navy-500">
              {room.type} · {room.code}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
              selected ? "bg-brand-100 text-brand-700" : room.available ? "bg-emerald-50 text-emerald-700" : "bg-navy-100 text-navy-500"
            }`}
          >
            {selected ? (room.available ? "Selected" : "Waitlist") : room.available ? "Free" : "Booked · join waitlist"}
          </span>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-sm text-navy-600">
          <Icon name="pin" className="h-4 w-4 text-navy-400" />
          {room.building}, floor {room.floor}
        </p>
        <div className="mt-2 text-sm text-navy-600">
          <p className="flex items-center gap-1.5">
            <Icon name="users" className="h-4 w-4 text-navy-400" />
            {room.capacity} seats · your group fills {fill}%
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-navy-100">
            <div className="h-full rounded-full bg-navy-700" style={{ width: `${fill}%` }} />
          </div>
        </div>
        {room.features.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {room.features.map((f) => (
              <span key={f} className="rounded-md bg-navy-50 px-1.5 py-0.5 text-xs text-navy-600">
                {FEATURE_LABEL[f]}
              </span>
            ))}
          </div>
        )}
      </button>
    </li>
  );
}

/** The room's bookings on the chosen day, with the requested time highlighted. */
function DayTimeline({ room, date, startAt, endAt }) {
  const dayStart = combine(date, "00:00");
  const dayEnd = new Date(dayStart.getTime() + 86400000);
  const { data } = useLoad(`/rooms/${room.id}/schedule`, { from: dayStart.toISOString(), to: dayEnd.toISOString() });
  const busy = data?.data ?? [];

  // Show 7:00–22:00, widened if a booking or the request falls outside it.
  const hours = [startAt, endAt, ...busy.flatMap((b) => [new Date(b.start_at), new Date(b.end_at)])]
    .map((d) => Math.max(0, Math.min(24, (d - dayStart) / 3600000)));
  const from = Math.floor(Math.min(7, ...hours));
  const to = Math.ceil(Math.max(22, ...hours));
  const pos = (d) => `${((Math.max(from, Math.min(to, (new Date(d) - dayStart) / 3600000)) - from) / (to - from)) * 100}%`;
  const width = (a, b) => `calc(${pos(b)} - ${pos(a)})`;

  return (
    <div>
      <p className="text-sm font-semibold text-navy-700">{room.name} on this day</p>
      <div className="relative mt-2 h-10 overflow-hidden rounded-lg bg-navy-50 ring-1 ring-navy-100">
        {busy.map((b, i) => (
          <div
            key={i}
            title={`Booked ${fmtTime(b.start_at)} – ${fmtTime(b.end_at)}`}
            className="absolute inset-y-0 bg-[repeating-linear-gradient(135deg,var(--color-navy-300)_0_4px,var(--color-navy-200)_4px_8px)]"
            style={{ left: pos(b.start_at), width: width(b.start_at, b.end_at) }}
          />
        ))}
        <div
          className="absolute inset-y-1 rounded-md bg-brand-500/85 ring-2 ring-white"
          style={{ left: pos(startAt), width: width(startAt, endAt) }}
          title="Your request"
        />
      </div>
      <div className="mt-1 flex justify-between text-xs text-navy-400 tabular-nums">
        {Array.from({ length: 5 }, (_, i) => Math.round(from + ((to - from) * i) / 4)).map((h) => (
          <span key={h}>{String(h).padStart(2, "0")}:00</span>
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-4 text-xs text-navy-500">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-brand-500" /> Your request</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-[repeating-linear-gradient(135deg,var(--color-navy-300)_0_3px,var(--color-navy-200)_3px_6px)]" /> Already booked</span>
        {busy.length === 0 && <span>No other bookings this day.</span>}
      </p>
    </div>
  );
}

function DetailsForm({ user, room, people, startAt, endAt, date, onDone, onConflict, waitlist }) {
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [offerWaitlist, setOfferWaitlist] = useState(false);
  const lastPayload = useRef(null);
  const purposes = useMemo(() => PURPOSES.filter((p) => user.role === "teacher" || !p.teacherOnly), [user.role]);
  const [purpose, setPurpose] = useState(user.role === "teacher" ? "class" : "study_group");
  const needsTeacher = PURPOSES.find((p) => p.id === purpose)?.needsTeacher;

  async function send(payload, toWaitlist) {
    setBusy(true);
    setErrors({});
    setMessage(null);
    setOfferWaitlist(false);
    try {
      const { data } = await api.post(toWaitlist ? "/waitlist" : "/bookings", payload);
      onDone(toWaitlist ? { waitlist: true, message: data.message, entry: data.data } : { booking: data.data });
    } catch (err) {
      const { message: msg, fields, conflicts } = readApiError(err);
      setErrors(fields);
      setMessage(
        conflicts?.length
          ? `${msg} Busy: ${conflicts.map((c) => `${fmtTime(c.start_at)}–${fmtTime(c.end_at)}`).join(", ")}.`
          : msg || (fields.start_at || fields.end_at || fields.attendees ? "Please check the time and group size above." : null),
      );
      if (conflicts?.length) {
        setOfferWaitlist(true);
        onConflict();
      }
      setBusy(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    lastPayload.current = { ...form, room_id: room.id, attendees: people, start_at: startAt.toISOString(), end_at: endAt.toISOString() };
    send(lastPayload.current, waitlist);
  }

  return (
    <Card className="animate-enter">
      <StepTitle n={3} title={waitlist ? "Join the waitlist" : "Booking details"} />
      {waitlist && (
        <Alert tone="warning" className="mb-5">
          <span className="font-semibold">{room.name} is already booked at this time.</span> Join the waitlist: if that booking is a
          no-show (nobody checks in within {NO_SHOW_MINUTES} minutes), the room is booked for you automatically and you get a
          notification.
        </Alert>
      )}
      <div className="mb-6 rounded-xl bg-navy-50 p-4">
        <p className="font-bold text-navy-900">
          {room.name} <span className="font-normal text-navy-500">· {room.building}</span>
        </p>
        <p className="text-sm text-navy-600">
          {fmtRange(startAt, endAt)} · {people} {people === 1 ? "person" : "people"} of {room.capacity} seats
        </p>
        <div className="mt-4">
          <DayTimeline room={room} date={date} startAt={startAt} endAt={endAt} />
        </div>
      </div>

      {message && (
        <Alert className="mb-5">
          {message}
          {offerWaitlist && (
            <div className="mt-3">
              <Button variant="dark" busy={busy} onClick={() => send(lastPayload.current, true)}>
                Join the waitlist instead
              </Button>
            </div>
          )}
        </Alert>
      )}

      <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2" noValidate>
        <Field label={user.role === "student" ? "Student ID" : "Staff ID"} required error={errors.university_id} hint="Must match the ID on your account.">
          <input name="university_id" defaultValue={user.university_id ?? ""} className={inputClass} aria-invalid={Boolean(errors.university_id)} required />
        </Field>
        <Field label="Purpose" required error={errors.purpose}>
          <select name="purpose" className={inputClass} value={purpose} onChange={(e) => setPurpose(e.target.value)} aria-invalid={Boolean(errors.purpose)}>
            {purposes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        {user.role === "student" && (
          <Field
            label="Batch"
            required
            error={errors.batch}
            hint={user.batch ? "From your profile. Your teacher sees it on class bookings." : "e.g. CSE-52. It will be saved to your profile."}
          >
            <input
              name="batch"
              defaultValue={user.batch ?? ""}
              readOnly={Boolean(user.batch)}
              placeholder="e.g. CSE-52"
              className={`${inputClass} ${user.batch ? "bg-navy-50" : ""}`}
              aria-invalid={Boolean(errors.batch)}
              required
            />
          </Field>
        )}
        {needsTeacher && <TeacherPicker user={user} error={errors.teacher_id} startAt={startAt} endAt={endAt} />}
        <Field label="Title" required error={errors.title} className="sm:col-span-2" hint="Shown to the admin, e.g. “CSE 321 lecture” or “Robotics club meeting”.">
          <input name="title" maxLength={120} className={inputClass} aria-invalid={Boolean(errors.title)} required />
        </Field>
        <Field label="Reason / description" required error={errors.reason} className="sm:col-span-2" hint="Why you need this room (at least 10 characters).">
          <textarea name="reason" rows={4} maxLength={1000} className={inputClass} aria-invalid={Boolean(errors.reason)} required />
        </Field>
        <Field label="Course code" optional error={errors.course_code}>
          <input name="course_code" maxLength={30} placeholder="e.g. CSE321" className={inputClass} />
        </Field>
        <Field label="Contact phone" optional error={errors.contact_phone}>
          <input name="contact_phone" type="tel" maxLength={30} placeholder="e.g. +880 1712 345678" className={inputClass} aria-invalid={Boolean(errors.contact_phone)} />
        </Field>
        <div className="flex flex-col-reverse gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm text-navy-500">
            <Icon name="shield" className="h-4 w-4 text-brand-500" />
            An administrator reviews every request. Once approved, someone must check in with the room QR within{" "}
            {NO_SHOW_MINUTES} minutes of the start, or the booking is cancelled automatically.
          </p>
          <Button type="submit" busy={busy} icon="arrow" variant={waitlist ? "dark" : "primary"}>
            {waitlist ? "Join waitlist" : "Send request"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function Success({ result, onAgain }) {
  const booking = result.booking;
  return (
    <Card className="mx-auto max-w-xl animate-rise text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">
        <Icon name={result.waitlist ? "clock" : "check"} className="h-7 w-7" />
      </span>
      <h1 className="mt-5 text-2xl font-extrabold text-navy-900">{result.waitlist ? "You're on the waitlist" : "Request sent"}</h1>
      {result.waitlist ? (
        <p className="mt-2 text-navy-600">{result.message} You can see your waitlist in My bookings.</p>
      ) : (
        <p className="mt-2 text-navy-600">
          <span className="font-semibold">{booking.room?.name}</span> is held for you on {fmtRange(booking.start_at, booking.end_at)}. An
          administrator will approve or reject it soon. You can follow it in My bookings. Remember: after approval, someone must check
          in (class QR, or the teacher pressing Start session) within {NO_SHOW_MINUTES} minutes of the start, or the room is released.
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button href="/dashboard/bookings" icon="calendar">
          My bookings
        </Button>
        <Button variant="outline" onClick={onAgain}>
          Book another
        </Button>
      </div>
    </Card>
  );
}

/** Student: what has my batch already booked? Highlights anything overlapping the chosen time. */
function BatchNotice({ user, startAt, endAt }) {
  const { data } = useLoad("/bookings/batch-check", { start: startAt.toISOString(), end: endAt.toISOString() });
  const [open, setOpen] = useState(false);
  if (!data) return null;

  if (!data.batch) {
    return (
      <Alert tone="info">
        Add your batch (e.g. CSE-52) in the form below or in your profile to see what your batchmates have already booked.
      </Alert>
    );
  }

  const overlapping = data.overlapping.filter((b) => !b.mine);
  const others = data.batch_bookings.filter((b) => !b.overlaps && !b.mine);
  const line = (b) => (
    <li key={b.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span className="font-semibold">{b.user?.name}</span>
      <span>booked</span>
      <span className="font-semibold">{b.room?.name}</span>
      <span>· {b.title}</span>
      <span>· {fmtRange(b.start_at, b.end_at)}</span>
      <span className="rounded-full bg-white/70 px-2 py-0.5 text-xs font-semibold ring-1 ring-current/20">{STATUS[b.status]?.label}</span>
    </li>
  );

  return (
    <div className="space-y-3">
      {overlapping.length > 0 ? (
        <Alert tone="warning">
          <p className="flex items-center gap-2 font-bold">
            <Icon name="clash" className="h-4 w-4" />
            Your batch ({data.batch}) already has {overlapping.length === 1 ? "a booking" : `${overlapping.length} bookings`} at this time
          </p>
          <ul className="mt-2 space-y-1 font-normal">{overlapping.map(line)}</ul>
          <p className="mt-2 font-normal">Check with your batchmates before booking again.</p>
        </Alert>
      ) : (
        <Alert tone="success">
          <span className="flex items-center gap-2">
            <Icon name="check" className="h-4 w-4" />
            Nobody in your batch ({data.batch}) has booked anything at this time.
          </span>
        </Alert>
      )}
      {others.length > 0 && (
        <div className="rounded-xl border border-navy-100 bg-white px-4 py-3 text-sm text-navy-700">
          <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between font-semibold text-navy-900">
            {others.length} other upcoming booking{others.length === 1 ? "" : "s"} by your batch
            <Icon name="chevronDown" className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
          {open && <ul className="mt-2 space-y-1.5">{others.map(line)}</ul>}
        </div>
      )}
    </div>
  );
}

/** Purpose = class: choose the department, then the teacher whose class it is. */
function TeacherPicker({ user, error, startAt, endAt }) {
  const { data } = useLoad("/teachers");
  const [dept, setDept] = useState(user.department ?? "");
  const [teacherId, setTeacherId] = useState(user.role === "teacher" ? String(user.id) : "");
  const teachers = data?.data ?? [];
  const departments = data?.departments ?? [];
  const deptKnown = departments.includes(dept);
  const shown = teachers.filter((t) => !dept || !deptKnown || t.department === dept);

  const check = useLoad(teacherId ? "/bookings/batch-check" : null, {
    teacher_id: teacherId,
    start: startAt.toISOString(),
    end: endAt.toISOString(),
  });
  const clashes = check.data?.teacher_classes ?? [];

  return (
    <div className="grid gap-5 rounded-xl border border-brand-200 bg-brand-50/40 p-4 sm:col-span-2 sm:grid-cols-2">
      <p className="flex items-center gap-2 text-sm font-semibold text-navy-800 sm:col-span-2">
        <Icon name="users" className="h-4 w-4 text-brand-600" />
        Whose class is this? The teacher can see this booking (with your batch) and cancel it if it&apos;s a mistake.
      </p>
      <Field label="Department / faculty">
        <select className={inputClass} value={deptKnown ? dept : ""} onChange={(e) => { setDept(e.target.value); setTeacherId(""); }}>
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Teacher" required error={error}>
        <select name="teacher_id" className={inputClass} value={teacherId} onChange={(e) => setTeacherId(e.target.value)} aria-invalid={Boolean(error)} required>
          <option value="" disabled>
            {data ? (shown.length ? "Choose a teacher…" : "No teachers in this department") : "Loading teachers…"}
          </option>
          {shown.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.id === user.id ? " (me)" : ""}
              {!deptKnown || !dept ? ` · ${t.department ?? "No department"}` : ""}
            </option>
          ))}
        </select>
      </Field>
      {clashes.length > 0 && (
        <Alert tone="warning" className="sm:col-span-2">
          This teacher already has {clashes.length === 1 ? "a class" : `${clashes.length} classes`} booked at this time:{" "}
          {clashes.map((c) => `${c.title} in ${c.room?.name} (${fmtTime(c.start_at)}–${fmtTime(c.end_at)}${c.batch ? `, batch ${c.batch}` : ""})`).join("; ")}.
        </Alert>
      )}
    </div>
  );
}
