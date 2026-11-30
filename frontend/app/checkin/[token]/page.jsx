"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import { useAuth } from "@/components/auth/AuthProvider";
import { Button, Spinner } from "@/components/dashboard/ui";
import { api, readApiError } from "@/lib/api";
import { fmtTime } from "@/lib/time";

/**
 * Target of the room QR code. Phone camera → this page → (sign in if needed) → checked in.
 */
export default function CheckInPage() {
  const { token } = useParams();
  const { user, ready } = useAuth();
  const router = useRouter();
  const [state, setState] = useState({ status: "working" });
  const sent = useRef(false);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace(`/student/login?next=${encodeURIComponent(`/checkin/${token}`)}`);
      return;
    }
    if (user.role !== "student" || sent.current) return;
    sent.current = true;
    api
      .post("/attendance/check-in", { token })
      .then(({ data }) => setState({ status: data.already ? "already" : "ok", text: data.message, booking: data.booking }))
      .catch((err) => {
        const { message, fields } = readApiError(err);
        setState({ status: "error", text: fields.token || message });
      });
  }, [ready, user, token, router]);

  const notStudent = ready && user && user.role !== "student";
  const shown = notStudent
    ? { status: "error", text: "Only students check in with room QR codes. Teachers see the attendance list in their dashboard." }
    : state;
  const ok = shown.status === "ok" || shown.status === "already";

  return (
    <main className="grid min-h-screen place-items-center bg-navy-50 px-4 py-10">
      <div className="w-full max-w-md animate-rise rounded-3xl bg-white p-8 text-center shadow-xl shadow-navy-900/10">
        <Link href="/" className="inline-block">
          <Image src="/images/logo.png" alt="Campus Nest Booking" width={807} height={309} className="mx-auto h-12 w-auto" priority />
        </Link>
        {shown.status === "working" ? (
          <Spinner label="Checking you in…" />
        ) : (
          <>
            <span className={`mx-auto mt-8 grid h-16 w-16 place-items-center rounded-2xl ${ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
              <Icon name={ok ? "check" : "x"} className="h-8 w-8" />
            </span>
            <h1 className="mt-5 text-2xl font-extrabold text-navy-900">{ok ? (shown.status === "ok" ? "You're checked in" : "Already checked in") : "Couldn't check you in"}</h1>
            <p className="mt-2 text-navy-600">{shown.text}</p>
            {shown.booking && (
              <div className="mt-5 rounded-xl bg-navy-50 p-4 text-sm">
                <p className="font-semibold text-navy-900">{shown.booking.room?.name}</p>
                <p className="text-navy-600">
                  {fmtTime(shown.booking.start_at)} – {fmtTime(shown.booking.end_at)} · {shown.booking.user?.name}
                </p>
              </div>
            )}
            <div className="mt-6 flex justify-center gap-2">
              <Button href="/dashboard/attendance" variant={ok ? "primary" : "dark"}>
                {ok ? "My check-ins" : "Try scanning again"}
              </Button>
              <Button href="/dashboard" variant="outline">
                Dashboard
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
