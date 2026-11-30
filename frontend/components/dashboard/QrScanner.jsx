"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";

/** Pulls the room token out of a scanned value: a full check-in URL or the bare token. */
export function tokenFrom(text) {
  const value = String(text).trim();
  const match = value.match(/\/checkin\/([A-Za-z0-9]+)/);
  return match ? match[1] : /^[A-Za-z0-9]{20,64}$/.test(value) ? value : null;
}

/** Back camera QR scanner (html5-qrcode, loaded only in the browser). Calls onScan(text) once per code. */
export default function QrScanner({ onScan, paused }) {
  const id = useId().replace(/:/g, "");
  const [error, setError] = useState(null);
  const last = useRef(null);
  const handleScan = useEffectEvent((text) => onScan(text));

  useEffect(() => {
    let scanner;
    let stopped = false;
    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (stopped) return;
        scanner = new Html5Qrcode(`qr-${id}`, { verbose: false });
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: (w, h) => ({ width: Math.min(w, h) * 0.7, height: Math.min(w, h) * 0.7 }) },
          (text) => {
            if (text === last.current) return;
            last.current = text;
            handleScan(text);
            setTimeout(() => (last.current = null), 4000);
          },
          () => {},
        );
        if (stopped) scanner.stop().catch(() => {});
      } catch {
        if (!stopped) setError("Can't open the camera. Allow camera access, or type the code below instead.");
      }
    })();
    return () => {
      stopped = true;
      if (scanner?.isScanning) scanner.stop().catch(() => {});
    };
  }, [id]);

  return (
    <div>
      <div
        id={`qr-${id}`}
        className={`mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-2xl bg-navy-950 transition-opacity [&_video]:h-full [&_video]:w-full [&_video]:object-cover ${paused ? "opacity-40" : ""}`}
      />
      {error && <p className="mt-3 text-center text-sm text-red-600">{error}</p>}
    </div>
  );
}
