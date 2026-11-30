"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "../Icon";
import { ROLE_LABEL, useAuth } from "./AuthProvider";
import { authPath } from "./AuthForm";

const PORTALS = [
  { role: "student", icon: "users", label: "Student", note: "Study rooms & group spaces" },
  { role: "teacher", icon: "calendar", label: "Teacher", note: "Classes, exams & meetings" },
];

// Small animated dropdown: closes on outside click and Escape.
function Dropdown({ button, children, align = "right" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      {button({ open, toggle: () => setOpen((v) => !v) })}
      <div
        inert={!open}
        className={`absolute top-full z-50 mt-2 w-64 origin-top rounded-2xl border border-navy-100 bg-white p-2 shadow-[0_20px_50px_-15px_rgb(0_32_72/0.35)] transition duration-200 ${
          align === "right" ? "right-0" : "left-0"
        } ${open ? "visible translate-y-0 scale-100 opacity-100" : "invisible -translate-y-1 scale-95 opacity-0"}`}
        onClick={() => setOpen(false)}
      >
        {children}
      </div>
    </div>
  );
}

function PortalLinks({ mode }) {
  return PORTALS.map((p) => (
    <Link
      key={p.role}
      href={authPath(p.role, mode)}
      className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-navy-50"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
        <Icon name={p.icon} className="h-4.5 w-4.5" />
      </span>
      <span>
        <span className="block text-sm font-semibold text-navy-900">{p.label}</span>
        <span className="block text-xs text-navy-400">{p.note}</span>
      </span>
    </Link>
  ));
}

const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

/** Desktop navbar buttons: Sign in / Sign up, or the signed-in user's menu. */
export default function NavAuth() {
  const { user, ready, signOut } = useAuth();

  // Reserve the space while the session check runs so the navbar doesn't jump.
  if (!ready) return <div className="hidden h-10 w-48 sm:block" aria-hidden="true" />;

  if (user) {
    return (
      <Dropdown
        button={({ open, toggle }) => (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            className="hidden items-center gap-2.5 rounded-full border border-navy-100 py-1 pr-3 pl-1 transition-colors hover:border-navy-300 sm:inline-flex"
          >
            <span className="grid h-8 w-8 place-items-center rounded-full bg-navy-900 text-xs font-bold text-white">
              {initials(user.name)}
            </span>
            <span className="max-w-32 truncate text-sm font-semibold text-navy-900">{user.name.split(" ")[0]}</span>
            <Icon name="chevronDown" className={`h-4 w-4 text-navy-400 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      >
        <div className="border-b border-navy-100 px-3 pt-2 pb-3">
          <p className="truncate font-semibold text-navy-900">{user.name}</p>
          <p className="truncate text-sm text-navy-400">{user.email}</p>
          <span className="mt-2 inline-block rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
            {ROLE_LABEL[user.role]}
          </span>
        </div>
        <Link
          href="/dashboard"
          className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-navy-700 transition-colors hover:bg-navy-50 hover:text-navy-900"
        >
          <Icon name="grid" className="h-4.5 w-4.5" />
          Dashboard
        </Link>
        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-navy-700 transition-colors hover:bg-red-50 hover:text-red-600"
        >
          <Icon name="logout" className="h-4.5 w-4.5" />
          Sign out
        </button>
      </Dropdown>
    );
  }

  return (
    <div className="hidden items-center gap-2 sm:flex">
      <Dropdown
        button={({ open, toggle }) => (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            className="inline-flex items-center gap-1 rounded-full px-4 py-2.5 text-sm font-semibold text-navy-900 transition-colors hover:bg-navy-50"
          >
            Sign in
            <Icon name="chevronDown" className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      >
        <p className="px-3 pt-1.5 pb-1 text-xs font-bold tracking-wider text-navy-400 uppercase">Sign in as</p>
        <PortalLinks mode="login" />
      </Dropdown>
      <Dropdown
        button={({ open, toggle }) => (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            className="inline-flex items-center gap-1 rounded-full bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-700"
          >
            Sign up
            <Icon name="chevronDown" className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      >
        <p className="px-3 pt-1.5 pb-1 text-xs font-bold tracking-wider text-navy-400 uppercase">Sign up as</p>
        <PortalLinks mode="register" />
      </Dropdown>
    </div>
  );
}

/** Auth links inside the mobile menu. */
export function MobileNavAuth({ onNavigate }) {
  const { user, ready, signOut } = useAuth();
  if (!ready) return null;

  if (user) {
    return (
      <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-navy-50 px-3 py-3">
        <Link href="/dashboard" onClick={onNavigate} className="min-w-0">
          <p className="truncate font-semibold text-navy-900">{user.name}</p>
          <p className="text-xs font-semibold text-brand-600">{ROLE_LABEL[user.role]} · Open dashboard →</p>
        </Link>
        <button
          type="button"
          onClick={() => {
            signOut();
            onNavigate();
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3.5 py-2 text-sm font-semibold text-navy-700 transition-colors hover:border-red-300 hover:text-red-600"
        >
          <Icon name="logout" className="h-4 w-4" />
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="mt-2 grid grid-cols-2 gap-2 border-t border-navy-100 pt-3">
      {PORTALS.map((p) => (
        <div key={p.role} className="rounded-xl bg-navy-50 p-3">
          <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900">
            <Icon name={p.icon} className="h-4 w-4 text-brand-500" />
            {p.label}
          </p>
          <div className="mt-2.5 flex gap-1.5">
            <Link
              href={authPath(p.role, "login")}
              onClick={onNavigate}
              className="flex-1 rounded-lg border border-navy-200 bg-white py-2 text-center text-sm font-semibold text-navy-900 transition-colors hover:border-navy-400"
            >
              Sign in
            </Link>
            <Link
              href={authPath(p.role, "register")}
              onClick={onNavigate}
              className="flex-1 rounded-lg bg-navy-900 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-navy-700"
            >
              Sign up
            </Link>
          </div>
        </div>
      ))}
    </div>
  );
}
