"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import { useAuth } from "@/components/auth/AuthProvider";
import { Alert, Button, Card, Empty, Field, Modal, PageHeader, Spinner, inputClass } from "@/components/dashboard/ui";
import QrModal from "@/components/dashboard/QrModal";
import { api, readApiError } from "@/lib/api";
import { getPosition } from "@/lib/device";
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

  const [building, setBuilding] = useState("");

  // Load the full list once and filter here, so the building list always has every building.
  const { data, error, loading, reload } = useLoad(isAdmin ? "/admin/rooms" : "/rooms");
  const all = data?.data ?? [];
  const buildings = [...new Set(all.map((r) => r.building))].sort();
  const term = q.trim().toLowerCase();
  const rooms = all.filter(
    (r) =>
      (!term || `${r.code} ${r.name} ${r.building} ${r.type}`.toLowerCase().includes(term)) &&
      (!building || r.building === building) &&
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
      setFlash({ tone: "error", text: readApiError(err).message ?? "Could not update the room." });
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
        <select value={building} onChange={(e) => setBuilding(e.target.value)} className={`${inputClass} w-48`} aria-label="Building">
          <option value="">All buildings</option>
          {buildings.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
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

      {flash && <Alert tone={flash.tone ?? "success"}>{flash.text ?? flash}</Alert>}
      {error && <Alert>{error}</Alert>}

      {loading && !data ? (
        <Spinner />
      ) : rooms.length === 0 ? (
        <Empty icon="building" title="No rooms found" text={minCap && !term && !building ? `No room seats ${minCap} people.` : "Try another search or filter."} />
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
  const [coords, setCoords] = useState({ latitude: room.latitude ?? "", longitude: room.longitude ?? "" });
  const [locating, setLocating] = useState(null); // null | "busy" | error text
  // Room types and buildings for the dropdowns (GET /admin/rooms/options).
  const { data: options, error: optionsError, loading: optionsLoading } = useLoad("/admin/rooms/options");

  // Fill the room's position from this device's GPS (stand in the room and press the button).
  async function useMyLocation() {
    setLocating("busy");
    const p = await getPosition(15000);
    if (p.error) {
      setLocating(p.error);
      return;
    }
    setCoords({ latitude: p.latitude.toFixed(7), longitude: p.longitude.toFixed(7) });
    setLocating(p.accuracy > 50 ? `Location found, but only accurate to about ${Math.round(p.accuracy)} m. Consider a bigger radius.` : null);
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage(null);
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const num = (v) => (v === "" || v == null ? null : Number(v));
    const payload = {
      ...f,
      floor: Number(f.floor),
      capacity: Number(f.capacity),
      latitude: num(coords.latitude),
      longitude: num(coords.longitude),
      radius_meters: num(f.radius_meters),
      features,
      is_active: f.is_active === "on",
    };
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
      <Field label="Room code" required error={errors.code} hint="Printed on the door, e.g. SB-101.">
        <input name="code" defaultValue={room.code} className={inputClass} required aria-invalid={Boolean(errors.code)} />
      </Field>
      <Field label="Name" required error={errors.name}>
        <input name="name" defaultValue={room.name} className={inputClass} required aria-invalid={Boolean(errors.name)} />
      </Field>
      {optionsError && <Alert className="sm:col-span-2">{optionsError}</Alert>}
      <Field label="Type" required error={errors.type}>
        <SelectOrNew
          name="type"
          initial={room.type}
          options={options?.types ?? FALLBACK_TYPES}
          loading={optionsLoading}
          placeholder="Choose a room type"
          newLabel="+ Add a new type…"
          newPlaceholder="e.g. Lecture hall"
          invalid={Boolean(errors.type)}
        />
      </Field>
      <Field label="Building" required error={errors.building}>
        <SelectOrNew
          name="building"
          initial={room.building}
          options={options?.buildings ?? []}
          loading={optionsLoading}
          placeholder="Choose a building"
          newLabel="+ Add a new building…"
          newPlaceholder="e.g. Science Block"
          invalid={Boolean(errors.building)}
        />
      </Field>
      <Field label="Floor" required error={errors.floor}>
        <input name="floor" type="number" defaultValue={room.floor ?? 0} className={inputClass} required />
      </Field>
      <Field label="Seats (capacity)" required error={errors.capacity}>
        <input name="capacity" type="number" min={1} defaultValue={room.capacity} className={inputClass} required />
      </Field>
      <fieldset className="grid gap-4 rounded-xl border border-navy-100 p-4 sm:col-span-2 sm:grid-cols-3">
        <legend className="px-1 text-sm font-semibold text-navy-700">Location for attendance check</legend>
        <Field label="Latitude" optional error={errors.latitude}>
          <input
            type="number"
            step="any"
            value={coords.latitude}
            onChange={(e) => setCoords((c) => ({ ...c, latitude: e.target.value }))}
            placeholder="23.7808875"
            className={inputClass}
          />
        </Field>
        <Field label="Longitude" optional error={errors.longitude}>
          <input
            type="number"
            step="any"
            value={coords.longitude}
            onChange={(e) => setCoords((c) => ({ ...c, longitude: e.target.value }))}
            placeholder="90.4071920"
            className={inputClass}
          />
        </Field>
        <Field label="Radius (m)" error={errors.radius_meters} hint="Students must be this close.">
          <input name="radius_meters" type="number" min={5} max={5000} defaultValue={room.radius_meters ?? 50} className={inputClass} />
        </Field>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
          <Button variant="outline" icon="pin" busy={locating === "busy"} onClick={useMyLocation}>
            Use my current location
          </Button>
          {locating && locating !== "busy" && <span role="alert" className="text-sm font-medium text-red-600">{locating}</span>}
          {!locating && <span className="text-xs text-navy-400">Leave empty to skip the location check for this room.</span>}
        </div>
      </fieldset>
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

// Used only if the options request fails, so the type dropdown is never empty.
const FALLBACK_TYPES = ["Classroom", "Lecture hall", "Seminar room", "Laboratory", "Computer lab", "Meeting room", "Group study", "Studio", "Auditorium"];
const NEW = "__new__";

/**
 * A dropdown of existing values plus "Add new…", which swaps in a text box.
 * The submitted value always goes out under `name`, so the form's FormData stays the same.
 */
function SelectOrNew({ name, initial, options, loading, placeholder, newLabel, newPlaceholder, invalid }) {
  const [value, setValue] = useState(initial ?? "");
  const [custom, setCustom] = useState(false);
  // Keep the room's current value selectable even if it isn't in the list.
  const list = value && !custom && !options.includes(value) ? [...options, value] : options;

  if (custom) {
    return (
      <div className="flex gap-2">
        <input
          name={name}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={newPlaceholder}
          className={inputClass}
          aria-invalid={invalid}
          autoFocus
          required
        />
        <Button
          variant="outline"
          onClick={() => {
            setCustom(false);
            setValue(initial ?? "");
          }}
        >
          List
        </Button>
      </div>
    );
  }

  return (
    <select
      name={name}
      value={value}
      onChange={(e) => {
        if (e.target.value === NEW) {
          setCustom(true);
          setValue("");
        } else {
          setValue(e.target.value);
        }
      }}
      className={inputClass}
      aria-invalid={invalid}
      required
    >
      <option value="" disabled>
        {loading && options.length === 0 ? "Loading…" : placeholder}
      </option>
      {list.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
      <option value={NEW}>{newLabel}</option>
    </select>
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
