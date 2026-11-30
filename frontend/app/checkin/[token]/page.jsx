"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import { useAuth } from "@/components/auth/AuthProvider";
import { Button, Spinner } from "@/components/dashboard/ui";
import { submitCheckIn } from "@/lib/checkin";
import { fmtTime } from "@/lib/time";

/**
 * Target of the room QR code. Phone camera → this page → (sign in if needed) → checked in.
 */
export default function CheckInPage() {
  const { token } = useParams();
  const { user, ready } = useAuth();
  const router = useRouter();
  const [state, setState] = useState({ status: "working" });
  const [attempt, setAttempt] = useState(0);
  const sent = useRef(-1);

  // Signed-in students only: sends the token with this device's ID and the phone's location.
  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace(`/student/login?next=${encodeURIComponent(`/checkin/${token}`)}`);
      return;
    }
    if (user.role !== "student" || sent.current === attempt) return;
    sent.current = attempt;
    submitCheckIn({ token }).then((r) =>
      setState(
        r.ok
          ? { status: r.data.already ? "already" : "ok", text: r.data.message, booking: r.data.booking }
          : { status: "error", text: r.message, retry: true },
      ),
    );
  }, [ready, user, token, router, attempt]);

  const retry = () => {
    setState({ status: "working" });
    setAttempt((a) => a + 1);
  };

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
            <p role={ok ? "status" : "alert"} className={`mt-2 ${ok ? "text-navy-600" : "font-medium text-red-600"}`}>
              {shown.text}
            </p>
            {shown.booking && (
              <div className="mt-5 rounded-xl bg-navy-50 p-4 text-sm">
                <p className="font-semibold text-navy-900">{shown.booking.room?.name}</p>
                <p className="text-navy-600">
                  {fmtTime(shown.booking.start_at)} – {fmtTime(shown.booking.end_at)} · {shown.booking.user?.name}
                </p>
              </div>
            )}
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {shown.retry && (
                <Button onClick={retry} icon="refresh">
                  Try again
                </Button>
              )}
              <Button href="/dashboard/attendance" variant={ok ? "primary" : "dark"}>
                {ok ? "My check-ins" : "Scan another code"}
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
