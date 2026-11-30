"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import { useAuth } from "@/components/auth/AuthProvider";
import { Alert, Button, Card, Empty, Field, Modal, PageHeader, Spinner, inputClass } from "@/components/dashboard/ui";
import { api, readApiError } from "@/lib/api";
import { FEATURES, FEATURE_LABEL } from "@/lib/rooms";
import { useLoad } from "@/lib/useLoad";

export default function RoomsPage() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const canQr = isAdmin || user.role === "teacher";

  const [q, setQ] = useState("");
  const [minCap, setMinCap] = useState("");
  const [editing, setEditing] = useState(null); // room object, or {} for a new one
  const [qrRoom, setQrRoom] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [flash, setFlash] = useState(null);

  const { data, error, loading, reload } = useLoad(isAdmin ? "/admin/rooms" : "/rooms", isAdmin ? {} : { min_capacity: minCap || undefined });
  const term = q.trim().toLowerCase();
  const rooms = (data?.data ?? []).filter(
    (r) =>
      (!term || `${r.code} ${r.name} ${r.building} ${r.type}`.toLowerCase().includes(term)) &&
      (!minCap || r.capacity >= Number(minCap)),
  );

  const done = (msg) => {
    setFlash(msg);
    reload();
  };

  async function toggleActive(room) {
    try {
      const { data: res } = await api.put(`/admin/rooms/${room.id}`, { ...room, is_active: !room.is_active });
      done(res.data.is_active ? `${room.name} is open for booking again.` : `${room.name} is closed. It no longer shows up for booking.`);
    } catch (err) {
      setFlash(null);
      alert(readApiError(err).message ?? "Could not update the room.");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? "Manage rooms" : canQr ? "Rooms & QR codes" : "Rooms"}
        text={
          isAdmin
            ? "Add rooms, close them for maintenance, and print the QR code for each door."
            : canQr
              ? "Show or print a room's QR code so students can check in to your class."
              : "Every bookable room on campus."
        }
      >
        {isAdmin && (
          <Button icon="plus" onClick={() => setEditing({})}>
            Add room
          </Button>
        )}
      </PageHeader>

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search code, name, building…"
          className={`${inputClass} max-w-xs`}
          aria-label="Search rooms"
        />
        <input
          type="number"
          min={1}
          value={minCap}
          onChange={(e) => setMinCap(e.target.value)}
          placeholder="Seats needed"
          className={`${inputClass} w-40`}
          aria-label="Minimum seats"
        />
      </div>

      {flash && <Alert tone="success">{flash}</Alert>}
      {error && <Alert>{error}</Alert>}

      {loading && !data ? (
        <Spinner />
      ) : rooms.length === 0 ? (
        <Empty icon="building" title="No rooms found" text={minCap ? `No room seats ${minCap} people.` : "Try another search."} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((r) => (
            <li key={r.id}>
              <Card className={`flex h-full flex-col ${r.is_active ? "" : "bg-navy-50/70"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold text-navy-900">{r.name}</p>
                    <p className="text-sm text-navy-500">
                      {r.type} · {r.code}
                    </p>
                  </div>
                  {!r.is_active && <span className="rounded-full bg-navy-200 px-2 py-0.5 text-xs font-semibold text-navy-700">Closed</span>}
                </div>
                <div className="mt-3 space-y-1 text-sm text-navy-600">
                  <p className="flex items-center gap-2">
                    <Icon name="pin" className="h-4 w-4 text-navy-400" /> {r.building}, floor {r.floor}
                  </p>
                  <p className="flex items-center gap-2">
                    <Icon name="users" className="h-4 w-4 text-navy-400" /> {r.capacity} seats
                  </p>
                  {isAdmin && (
                    <p className="flex items-center gap-2">
                      <Icon name="calendar" className="h-4 w-4 text-navy-400" /> {r.bookings_count} bookings so far
                    </p>
                  )}
                </div>
                {r.description && <p className="mt-2 text-sm text-navy-500">{r.description}</p>}
                <div className="mt-3 flex flex-wrap gap-1">
                  {r.features.map((f) => (
                    <span key={f} className="rounded-md bg-navy-50 px-1.5 py-0.5 text-xs text-navy-600">
                      {FEATURE_LABEL[f] ?? f}
                    </span>
                  ))}
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  {canQr && (
                    <Button variant="dark" icon="qr" onClick={() => setQrRoom(r)}>
                      QR code
                    </Button>
                  )}
                  {!isAdmin && (
                    <Button variant={canQr ? "outline" : "primary"} href={`/dashboard/book?room=${r.id}`}>
                      Book
                    </Button>
                  )}
                  {isAdmin && (
                    <>
                      <Button variant="outline" icon="edit" onClick={() => setEditing(r)}>
                        Edit
                      </Button>
                      <Button variant="ghost" onClick={() => toggleActive(r)}>
                        {r.is_active ? "Close" : "Re-open"}
                      </Button>
                      <Button variant="ghost" className="text-red-600 hover:bg-red-50" icon="trash" onClick={() => setDeleting(r)} aria-label={`Delete ${r.name}`} />
                    </>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {isAdmin && (
        <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? `Edit ${editing.name}` : "Add a room"} wide>
          {editing && (
            <RoomForm
              room={editing}
              onSaved={(msg) => {
                setEditing(null);
                done(msg);
              }}
              onCancel={() => setEditing(null)}
            />
          )}
        </Modal>
      )}
      {isAdmin && (
        <DeleteModal
          key={deleting?.id}
          room={deleting}
          onClose={() => setDeleting(null)}
          onDone={(msg) => {
            setDeleting(null);
            done(msg);
          }}
        />
      )}
      <QrModal key={qrRoom?.id} room={qrRoom} onClose={() => setQrRoom(null)} canRegenerate={isAdmin} />
    </div>
  );
}

function RoomForm({ room, onSaved, onCancel }) {
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [features, setFeatures] = useState(room.features ?? []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage(null);
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const payload = { ...f, floor: Number(f.floor), capacity: Number(f.capacity), features, is_active: f.is_active === "on" };
    try {
      const { data } = room.id ? await api.put(`/admin/rooms/${room.id}`, payload) : await api.post("/admin/rooms", payload);
      onSaved(data.message);
    } catch (err) {
      const r = readApiError(err);
      setErrors(r.fields);
      setMessage(r.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
      {message && <Alert className="sm:col-span-2">{message}</Alert>}
      <Field label="Room code" error={errors.code} hint="Printed on the door, e.g. SB-101.">
        <input name="code" defaultValue={room.code} className={inputClass} required aria-invalid={Boolean(errors.code)} />
      </Field>
      <Field label="Name" error={errors.name}>
        <input name="name" defaultValue={room.name} className={inputClass} required aria-invalid={Boolean(errors.name)} />
      </Field>
      <Field label="Type" error={errors.type}>
        <input name="type" defaultValue={room.type} list="room-types" placeholder="e.g. Lecture hall" className={inputClass} required />
        <datalist id="room-types">
          {["Lecture hall", "Seminar room", "Laboratory", "Computer lab", "Meeting room", "Group study", "Studio", "Auditorium"].map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </Field>
      <Field label="Building" error={errors.building}>
        <input name="building" defaultValue={room.building} className={inputClass} required />
      </Field>
      <Field label="Floor" error={errors.floor}>
        <input name="floor" type="number" defaultValue={room.floor ?? 0} className={inputClass} required />
      </Field>
      <Field label="Seats (capacity)" error={errors.capacity}>
        <input name="capacity" type="number" min={1} defaultValue={room.capacity} className={inputClass} required />
      </Field>
      <div className="sm:col-span-2">
        <p className="text-sm font-semibold text-navy-700">Features</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {FEATURES.map((f) => {
            const on = features.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => setFeatures((cur) => (on ? cur.filter((x) => x !== f.id) : [...cur, f.id]))}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                  on ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 text-navy-700 hover:border-navy-400"
                }`}
              >
                {on && <Icon name="check" className="h-3.5 w-3.5" />}
                {f.label}
              </button>
            );
          })}
        </div>
      </div>
      <Field label="Description" optional error={errors.description} className="sm:col-span-2">
        <textarea name="description" rows={2} defaultValue={room.description ?? ""} className={inputClass} />
      </Field>
      <label className="flex items-center gap-2 text-sm font-medium text-navy-700 sm:col-span-2">
        <input type="checkbox" name="is_active" defaultChecked={room.is_active ?? true} className="h-4 w-4 accent-brand-500" />
        Open for booking
      </label>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" busy={busy}>
          {room.id ? "Save changes" : "Add room"}
        </Button>
      </div>
    </form>
  );
}

function DeleteModal({ room, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function remove() {
    setBusy(true);
    try {
      const { data } = await api.delete(`/admin/rooms/${room.id}`);
      onDone(data.message);
    } catch (err) {
      setError(readApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={Boolean(room)} onClose={onClose} title={`Delete ${room?.name ?? "room"}?`}>
      {error && <Alert className="mb-4">{error}</Alert>}
      <p className="text-navy-600">This removes the room and its booking history. To stop bookings for a while, close the room instead.</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Keep it
        </Button>
        <Button variant="danger" busy={busy} onClick={remove}>
          Delete room
        </Button>
      </div>
    </Modal>
  );
}

function QrModal({ room, onClose, canRegenerate }) {
  const [qr, setQr] = useState(null);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!room) return;
    let cancelled = false;
    api
      .get(`/rooms/${room.id}/qr`)
      .then(({ data }) => !cancelled && setQr(data))
      .catch((err) => !cancelled && setError(readApiError(err).message));
    return () => {
      cancelled = true;
    };
  }, [room, tick]);

  function print() {
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    const w = window.open("", "_blank", "width=600,height=760");
    if (!w) return;
    w.document.write(`<!doctype html><title>${esc(room.code)} QR</title>
      <body style="font-family:system-ui,sans-serif;text-align:center;padding:40px;color:#002048">
      <h1 style="margin:0;font-size:40px">${esc(room.name)}</h1>
      <p style="font-size:20px;margin:6px 0 24px">${esc(room.code)} · ${esc(room.building)}</p>
      <div style="width:360px;margin:auto">${qr.svg}</div>
      <p style="font-size:18px;margin-top:24px">Students: scan to check in to your class</p>
      <p style="font-size:12px;color:#5f7aab">Campus Nest Booking</p>
      <script>window.onload=()=>{window.print()}</script></body>`);
    w.document.close();
  }

  function download() {
    const url = URL.createObjectURL(new Blob([qr.svg], { type: "image/svg+xml" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${room.code}-qr.svg` });
    a.click();
    URL.revokeObjectURL(url);
  }

  async function regenerate() {
    if (!confirm("Create a new QR code? The old printed code will stop working.")) return;
    setBusy(true);
    try {
      await api.post(`/admin/rooms/${room.id}/qr`);
      setQr(null);
      setError(null);
      setTick((t) => t + 1);
    } catch (err) {
      setError(readApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={Boolean(room)} onClose={onClose} title={room ? `${room.name} · QR code` : "QR code"}>
      {error && <Alert>{error}</Alert>}
      {!qr && !error && <Spinner />}
      {qr && (
        <div className="text-center">
          {/* SVG is generated by our own backend from the room's check-in URL. */}
          <div className="mx-auto w-64 rounded-2xl bg-white p-3 ring-1 ring-navy-100 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr.svg }} />
          <p className="mt-4 text-sm text-navy-600">
            Put this on the door or show it on the projector. Students scan it with their phone to check in while your
            approved booking is running (from 15 minutes before the start).
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button icon="printer" onClick={print}>
              Print
            </Button>
            <Button variant="outline" icon="download" onClick={download}>
              Download SVG
            </Button>
            {canRegenerate && (
              <Button variant="ghost" icon="refresh" busy={busy} onClick={regenerate}>
                New code
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
