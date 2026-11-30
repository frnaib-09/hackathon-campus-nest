"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Icon from "../Icon";
import { ROLE_LABEL, useAuth } from "../auth/AuthProvider";
import Notifications from "./Notifications";
import { Spinner } from "./ui";

const NAV = {
  student: [
    { href: "/dashboard", label: "Overview", icon: "grid" },
    { href: "/dashboard/book", label: "Book a room", icon: "plus" },
    { href: "/dashboard/bookings", label: "My bookings", icon: "calendar" },
    { href: "/dashboard/attendance", label: "Check in (QR)", icon: "qr" },
    { href: "/dashboard/rooms", label: "Rooms", icon: "building" },
    { href: "/dashboard/profile", label: "Profile", icon: "user" },
  ],
  teacher: [
    { href: "/dashboard", label: "Overview", icon: "grid" },
    { href: "/dashboard/book", label: "Book a room", icon: "plus" },
    { href: "/dashboard/bookings", label: "My bookings", icon: "calendar" },
    { href: "/dashboard/attendance", label: "Attendance", icon: "users" },
    { href: "/dashboard/rooms", label: "Rooms & QR codes", icon: "building" },
    { href: "/dashboard/profile", label: "Profile", icon: "user" },
  ],
  admin: [
    { href: "/dashboard", label: "Overview", icon: "grid" },
    { href: "/dashboard/bookings", label: "Booking requests", icon: "list" },
    { href: "/dashboard/rooms", label: "Manage rooms", icon: "building" },
    { href: "/dashboard/users", label: "Users", icon: "users" },
    { href: "/dashboard/profile", label: "Profile", icon: "user" },
  ],
};

const initials = (name = "") =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

export default function DashboardShell({ children }) {
  const { user, ready, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Set while the user is deliberately signing out, so the guard below doesn't send them to the login page.
  const signingOut = useRef(false);

  // Must be signed in. Send guests to sign in and bring them back here afterwards.
  useEffect(() => {
    if (ready && !user && !signingOut.current) router.replace(`/student/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, user, router, pathname]);

  if (!ready || !user) return <Spinner label="Checking your session…" />;

  const nav = NAV[user.role] ?? [];
  const active = (href) => (href === "/dashboard" ? pathname === href : pathname.startsWith(href));

  const links = (
    <nav className="space-y-1">
      {nav.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          onClick={() => setOpen(false)}
          aria-current={active(item.href) ? "page" : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition ${
            active(item.href) ? "bg-white/10 text-white" : "text-navy-200 hover:bg-white/5 hover:text-white"
          }`}
        >
          <Icon name={item.icon} className={`h-5 w-5 ${active(item.href) ? "text-brand-400" : ""}`} />
          {item.label}
        </Link>
      ))}
    </nav>
  );

  const userCard = (
    <div className="rounded-2xl bg-white/5 p-3">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-500 text-sm font-bold text-white">
          {initials(user.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{user.name}</p>
          <p className="truncate text-xs text-navy-300">
            {ROLE_LABEL[user.role]} · {user.university_id}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={async () => {
          signingOut.current = true;
          router.replace("/");
          await signOut();
        }}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 py-2 text-sm font-semibold text-navy-100 transition hover:border-red-300 hover:text-red-200"
      >
        <Icon name="logout" className="h-4 w-4" />
        Sign out
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-navy-50">
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-68 shrink-0 flex-col gap-6 bg-navy-900 p-5 lg:flex">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="block w-fit rounded-xl bg-white px-3 py-2">
            <Image src="/images/logo.png" alt="Campus Nest Booking" width={807} height={309} className="h-10 w-auto" priority />
          </Link>
          <Notifications dark />
        </div>
        <p className="px-3 text-xs font-bold tracking-[0.16em] text-brand-400 uppercase">{ROLE_LABEL[user.role]} dashboard</p>
        <div className="flex-1 overflow-y-auto">{links}</div>
        {userCard}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* mobile top bar */}
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-navy-100 bg-white px-4 py-3 lg:hidden">
          <Link href="/">
            <Image src="/images/logo.png" alt="Campus Nest Booking" width={807} height={309} className="h-10 w-auto" />
          </Link>
          <div className="flex items-center gap-1">
            <Notifications />
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              className="rounded-lg p-2 text-navy-900 hover:bg-navy-50"
            >
              <Icon name={open ? "close" : "menu"} className="h-6 w-6" />
            </button>
          </div>
        </header>
        {open && (
          <div className="animate-enter space-y-4 bg-navy-900 p-4 lg:hidden">
            {links}
            {userCard}
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}

/** Wrap a page that only some roles may see. */
export function RoleGate({ roles, children }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) {
    return (
      <div className="rounded-2xl border border-navy-100 bg-white p-10 text-center">
        <p className="font-bold text-navy-900">This page isn&apos;t available for your account.</p>
        <Link href="/dashboard" className="mt-3 inline-block font-semibold text-brand-600">
          Back to overview
        </Link>
      </div>
    );
  }
  return children;
}
