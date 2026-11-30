"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import Icon from "../Icon";
import { STATUS, displayStatus } from "@/lib/rooms";

export const inputClass =
  "w-full rounded-xl border border-navy-200 bg-white px-3.5 py-2.5 text-[15px] text-navy-900 outline-none transition placeholder:text-navy-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 disabled:bg-navy-50 disabled:text-navy-500 aria-[invalid=true]:border-red-400";

export function PageHeader({ title, text, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">{title}</h1>
        {text && <p className="mt-1.5 max-w-2xl text-navy-500">{text}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Card({ className = "", children, ...props }) {
  return (
    <div className={`rounded-2xl border border-navy-100 bg-white p-5 shadow-[0_8px_30px_-18px_rgb(0_32_72/0.25)] sm:p-6 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ children, action }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-lg font-bold text-navy-900">{children}</h2>
      {action}
    </div>
  );
}

/** A single headline number. Text stays in navy ink; the icon chip carries the accent. */
export function StatTile({ label, value, icon, hint, accent = "navy" }) {
  const chip = {
    navy: "bg-navy-50 text-navy-700",
    brand: "bg-brand-50 text-brand-600",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
  }[accent];
  return (
    <div className="rounded-2xl border border-navy-100 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-navy-500">{label}</p>
        {icon && (
          <span className={`grid h-9 w-9 place-items-center rounded-xl ${chip}`}>
            <Icon name={icon} className="h-4.5 w-4.5" />
          </span>
        )}
      </div>
      <p className="mt-2 text-3xl font-extrabold tracking-tight text-navy-900 tabular-nums">{value ?? "–"}</p>
      {hint && <p className="mt-1 text-xs text-navy-400">{hint}</p>}
    </div>
  );
}

export function StatusBadge({ booking, status }) {
  const key = status ?? displayStatus(booking);
  const s = STATUS[key] ?? STATUS.pending;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${s.className}`}>
      <Icon name={s.icon} className="h-3.5 w-3.5" />
      {s.label}
    </span>
  );
}

const BTN = {
  primary: "bg-brand-500 text-white shadow-md shadow-brand-500/20 hover:bg-brand-600",
  dark: "bg-navy-900 text-white hover:bg-navy-700",
  outline: "border border-navy-200 bg-white text-navy-800 hover:border-navy-400",
  danger: "border border-red-200 bg-white text-red-600 hover:bg-red-50",
  success: "bg-emerald-600 text-white hover:bg-emerald-700",
  ghost: "text-navy-600 hover:bg-navy-50",
};

export function Button({ variant = "primary", busy, href, icon, className = "", children, ...props }) {
  const cls = `inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:pointer-events-none disabled:opacity-60 ${BTN[variant]} ${className}`;
  const content = busy ? (
    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />
  ) : (
    <>
      {icon && <Icon name={icon} className="h-4 w-4" />}
      {children}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={cls}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" disabled={busy || props.disabled} className={cls} {...props}>
      {content}
    </button>
  );
}

/** Red star after the label of a field that must be filled in. */
export function RequiredMark() {
  return (
    <span className="ml-0.5 text-red-600" aria-hidden="true">
      *
    </span>
  );
}

export function Field({ label, error, hint, optional, required, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="flex items-baseline justify-between text-sm font-semibold text-navy-700">
        <span>
          {label}
          {required && <RequiredMark />}
        </span>
        {optional && <span className="text-xs font-normal text-navy-400">Optional</span>}
      </span>
      {/* An error turns the control's border red too, even if it doesn't set aria-invalid itself. */}
      <div className={`mt-1.5 ${error ? "[&_:is(input,select,textarea)]:border-red-400" : ""}`}>{children}</div>
      {error ? (
        <span className="mt-1.5 block animate-enter text-sm text-red-600">{error}</span>
      ) : (
        hint && <span className="mt-1.5 block text-xs text-navy-400">{hint}</span>
      )}
    </label>
  );
}

export function Alert({ tone = "error", children, className = "" }) {
  const cls = {
    error: "border-red-200 bg-red-50 text-red-700",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    info: "border-navy-100 bg-navy-50 text-navy-700",
    warning: "border-amber-200 bg-amber-50 text-amber-800",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`animate-enter rounded-xl border px-4 py-3 text-sm font-medium ${cls} ${className}`}>
      {children}
    </div>
  );
}

export function Empty({ icon = "calendar", title, text, children }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-navy-200 px-6 py-12 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-navy-50 text-navy-400">
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <p className="mt-4 font-bold text-navy-900">{title}</p>
      {text && <p className="mx-auto mt-1 max-w-sm text-sm text-navy-500">{text}</p>}
      {children && <div className="mt-5 flex justify-center gap-2">{children}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading…" }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-navy-500" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-navy-200 border-t-brand-500" />
      {label}
    </div>
  );
}

/** Native <dialog>: focus trap, Escape and backdrop for free. */
export function Modal({ open, onClose, title, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={`m-auto w-[calc(100%-2rem)] rounded-2xl p-0 shadow-2xl backdrop:bg-navy-950/50 backdrop:backdrop-blur-sm ${wide ? "max-w-2xl" : "max-w-lg"}`}
    >
      {open && (
        <div className="max-h-[85vh] overflow-y-auto p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <h2 className="text-xl font-bold text-navy-900">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-navy-400 hover:bg-navy-50 hover:text-navy-800">
              <Icon name="close" className="h-5 w-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Tabs({ value, onChange, options }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl bg-navy-100/70 p-1 text-sm font-semibold">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3.5 py-1.5 transition ${value === o.value ? "bg-white text-navy-900 shadow-sm" : "text-navy-500 hover:text-navy-900"}`}
        >
          {o.label}
          {o.count != null && <span className="ml-1.5 text-xs text-navy-400 tabular-nums">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
