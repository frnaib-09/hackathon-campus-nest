"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "../Icon";
import { useAuth } from "./AuthProvider";
import { readApiError } from "@/lib/api";
import { DEMO_ACCOUNTS } from "@/lib/demoAccounts";

// Paths per role. Admin only has /login (admins are built in); students and teachers are prefixed.
export const authPath = (role, mode) => (role === "admin" ? `/${mode}` : `/${role}/${mode}`);

// Where to go after signing in: ?next=/some/path (same-site paths only), else the dashboard.
function nextPath() {
  try {
    const next = new URLSearchParams(window.location.search).get("next");
    if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  } catch {}
  return "/dashboard";
}

const ROLES = {
  student: {
    label: "Student",
    idLabel: "Student ID",
    idPlaceholder: "e.g. 20240117",
    headline: "Your next study room is one click away.",
    points: ["Only see rooms big enough for your group", "Book group spaces for any time you need", "Check in to class by scanning the door QR"],
  },
  teacher: {
    label: "Teacher",
    idLabel: "Staff ID",
    idPlaceholder: "e.g. FAC-0423",
    headline: "Rooms for classes, exams and meetings.",
    points: ["Reserve lecture halls and labs for any time", "Take attendance with room QR codes", "Track every request in your dashboard"],
  },
  admin: {
    label: "Administrator",
    headline: "Manage every room on campus.",
    points: ["Approve or reject booking requests", "Add rooms and close them for maintenance", "Print a QR code for every room"],
  },
};

const inputClass =
  "w-full rounded-xl border bg-white px-4 py-3 text-[15px] text-navy-900 outline-none transition placeholder:text-navy-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15";

function Field({ label, name, error, hint, optional, children, ...props }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm font-semibold text-navy-700">
        <span>
          {label}
          {props.required && (
            <span className="ml-0.5 text-red-600" aria-hidden="true">
              *
            </span>
          )}
        </span>
        {optional && <span className="text-xs font-normal text-navy-400">Optional</span>}
      </span>
      <div className="relative mt-1.5">
        <input
          name={name}
          aria-invalid={Boolean(error)}
          className={`${inputClass} ${error ? "border-red-400" : "border-navy-200"} ${children ? "pr-12" : ""}`}
          {...props}
        />
        {children}
      </div>
      {error ? (
        <span className="mt-1.5 block animate-enter text-sm text-red-600">{error}</span>
      ) : (
        hint && <span className="mt-1.5 block text-xs text-navy-400">{hint}</span>
      )}
    </label>
  );
}

function PasswordField(props) {
  const [show, setShow] = useState(false);
  return (
    <Field type={show ? "text" : "password"} {...props}>
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center text-navy-400 transition-colors hover:text-navy-700"
      >
        <Icon name={show ? "eyeOff" : "eye"} className="h-5 w-5" />
      </button>
    </Field>
  );
}

// TESTING ONLY: shows the seeded account for this role and fills the form with it.
function DemoAccount({ role, onUse }) {
  const account = DEMO_ACCOUNTS[role];
  const [copied, setCopied] = useState(null);
  if (!account) return null;

  const copy = async (key) => {
    try {
      await navigator.clipboard.writeText(account[key]);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {}
  };

  return (
    <div className="mt-6 rounded-2xl border border-dashed border-brand-300 bg-brand-50 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-bold text-navy-900">
          <Icon name="key" className="h-4 w-4 text-brand-600" />
          Demo {ROLES[role].label.toLowerCase()} account
        </p>
        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold tracking-wide text-brand-700 uppercase ring-1 ring-brand-200">
          Testing
        </span>
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        {[
          ["email", "Email"],
          ["password", "Password"],
        ].map(([key, label]) => (
          <div key={key} className="flex items-center gap-2">
            <dt className="w-18 shrink-0 text-navy-500">{label}</dt>
            <dd className="min-w-0 flex-1 truncate font-mono font-medium text-navy-900">{account[key]}</dd>
            <button
              type="button"
              onClick={() => copy(key)}
              className="shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-white"
            >
              {copied === key ? "Copied" : "Copy"}
            </button>
          </div>
        ))}
      </dl>
      <button
        type="button"
        onClick={() => onUse(account)}
        className="mt-3 w-full rounded-xl border border-brand-300 bg-white py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100"
      >
        Fill in these details
      </button>
    </div>
  );
}

export default function AuthForm({ role, mode }) {
  const cfg = ROLES[role];
  const isLogin = mode === "login";
  const router = useRouter();
  const { user, ready, authenticate } = useAuth();
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [registered, setRegistered] = useState(null); // message after a sign-up that awaits approval
  const formRef = useRef(null);

  const fillDemo = ({ email, password }) => {
    const form = formRef.current;
    if (!form) return;
    form.elements.email.value = email;
    form.elements.password.value = password;
    setErrors({});
    setMessage(null);
    form.querySelector('button[type="submit"]')?.focus();
  };

  // Already signed in → no reason to stay on an auth page.
  useEffect(() => {
    if (ready && user && !busy) router.replace(nextPath());
  }, [ready, user, busy, router]);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage(null);
    const payload = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const result = await authenticate(role, mode, payload);
      if (result?.pending) {
        // Sign-up done, but the account must be approved by an admin before signing in.
        setRegistered(result.message);
        setBusy(false);
        return;
      }
      router.replace(nextPath());
    } catch (err) {
      const { message: msg, fields } = readApiError(err);
      setErrors(fields);
      setMessage(msg);
      setBusy(false);
    }
  }

  const otherRole = role === "student" ? "teacher" : role === "teacher" ? "student" : null;

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      {/* brand panel */}
      <aside className="relative hidden overflow-hidden bg-navy-900 p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full border-[56px] border-white/[0.04]" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full border-[56px] border-brand-500/15" />

        <Link href="/" className="relative inline-block w-fit rounded-2xl bg-white px-4 py-2.5 shadow-lg shadow-black/20 transition-transform hover:-translate-y-0.5">
          <Image src="/images/logo.png" alt="Campus Nest Booking" width={807} height={309} priority className="h-12 w-auto" />
        </Link>

        <div className="relative my-auto max-w-md animate-rise">
          <p className="text-sm font-bold tracking-[0.18em] text-brand-400 uppercase">{cfg.label} portal</p>
          <h2 className="mt-4 text-4xl leading-tight font-extrabold tracking-tight">{cfg.headline}</h2>
          <ul className="mt-8 space-y-4">
            {cfg.points.map((p) => (
              <li key={p} className="flex items-center gap-3 text-navy-100">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-500 text-white">
                  <Icon name="check" className="h-4 w-4" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-sm text-navy-300">Campus Nest Booking · University room booking system</p>
      </aside>

      {/* form */}
      <main className="flex flex-col bg-navy-50 px-4 py-8 sm:px-6 lg:bg-white">
        <div className="flex items-center justify-between">
          <Link href="/" className="lg:hidden">
            <Image src="/images/logo.png" alt="Campus Nest Booking" width={807} height={309} priority className="h-14 w-auto" />
          </Link>
          <Link href="/" className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium text-navy-500 transition-colors hover:text-brand-600">
            <Icon name="arrow" className="h-4 w-4 rotate-180" />
            Back to home
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-md animate-rise py-10">
          {otherRole && (
            <div className="mb-8 grid grid-cols-2 gap-1 rounded-full bg-navy-100/70 p-1.5 text-sm font-semibold">
              {["student", "teacher"].map((r) => (
                <Link
                  key={r}
                  href={authPath(r, mode)}
                  aria-current={r === role ? "page" : undefined}
                  className={`rounded-full py-2 text-center transition ${
                    r === role ? "bg-navy-900 text-white shadow-md" : "text-navy-600 hover:text-navy-900"
                  }`}
                >
                  {ROLES[r].label}
                </Link>
              ))}
            </div>
          )}

          {registered ? (
            <div className="animate-enter text-center" role="status">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-700">
                <Icon name="clock" className="h-7 w-7" />
              </span>
              <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-navy-900">Waiting for approval</h1>
              <p className="mt-3 text-navy-600">{registered}</p>
              <p className="mt-2 text-sm text-navy-500">
                An administrator checks that every {cfg.label.toLowerCase()} account belongs to a real member of the university before it can book rooms.
              </p>
              <Link
                href={authPath(role, "login")}
                className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-3 font-semibold text-white transition hover:bg-navy-700"
              >
                Go to sign in
              </Link>
            </div>
          ) : (
            <>
          <h1 className="text-3xl font-extrabold tracking-tight text-navy-900">
            {isLogin ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-2 text-navy-500">
            {isLogin
              ? `Sign in to your ${cfg.label.toLowerCase()} account.`
              : `Sign up as a ${cfg.label.toLowerCase()}. An administrator approves new accounts before they can book rooms.`}
          </p>

          {message && (
            <p role="alert" className="mt-6 animate-enter rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {message}
            </p>
          )}

          {isLogin && <DemoAccount role={role} onUse={fillDemo} />}

          <form ref={formRef} onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
            {!isLogin && (
              <Field label="Full name" name="name" autoComplete="name" required error={errors.name} placeholder="Your full name" />
            )}
            {!isLogin && role !== "admin" && (
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={cfg.idLabel} name="university_id" required error={errors.university_id} placeholder={cfg.idPlaceholder} />
                <Field label="Department" name="department" optional error={errors.department} placeholder="e.g. CSE" />
              </div>
            )}
            {!isLogin && role === "student" && (
              <Field
                label="Batch"
                name="batch"
                required
                error={errors.batch}
                placeholder="e.g. CSE-52"
                hint="Teachers see your batch on class bookings, and batchmates see each other's bookings."
              />
            )}
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              required
              error={errors.email}
              placeholder="you@university.edu"
            />
            <PasswordField
              label="Password"
              name="password"
              autoComplete={isLogin ? "current-password" : "new-password"}
              required
              error={errors.password}
              hint={isLogin ? null : "At least 8 characters."}
              placeholder="••••••••"
            />
            {!isLogin && (
              <PasswordField
                label="Confirm password"
                name="password_confirmation"
                autoComplete="new-password"
                required
                error={errors.password_confirmation}
                placeholder="••••••••"
              />
            )}
            <button
              type="submit"
              disabled={busy}
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 py-3.5 font-semibold text-white shadow-lg shadow-brand-500/25 transition-all hover:-translate-y-0.5 hover:bg-brand-600 disabled:pointer-events-none disabled:opacity-70"
            >
              {busy ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <>
                  {isLogin ? "Sign in" : "Create account"}
                  <Icon name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </button>
          </form>
            </>
          )}

          {role !== "admin" && !registered && (
            <p className="mt-8 text-center text-sm text-navy-500">
              {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
              <Link href={authPath(role, isLogin ? "register" : "login")} className="font-semibold text-brand-600 transition-colors hover:text-brand-700">
                {isLogin ? "Sign up" : "Sign in"}
              </Link>
            </p>
          )}

          {role === "admin" && (
            <p className="mt-8 text-center text-sm text-navy-400">
              Not an admin?{" "}
              <Link href={authPath("student", "login")} className="font-medium text-navy-600 transition-colors hover:text-brand-600">
                Student / teacher sign in
              </Link>
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
