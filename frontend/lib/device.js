// Anti-proxy: a random ID for this browser, kept in localStorage and sent with sign-in and check-in.
// The API binds a student's account to the first device that signs in.

const KEY = "cn_device_id";

function uuid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  // Fallback for older browsers / non-secure contexts.
  const b = new Uint8Array(16);
  (typeof crypto !== "undefined" ? crypto : { getRandomValues: (a) => a.map(() => Math.floor(Math.random() * 256)) }).getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function getDeviceId() {
  try {
    let id = window.localStorage.getItem(KEY);
    if (!id) {
      id = uuid();
      window.localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    // Private mode with storage blocked: still send something stable for this page load.
    window.__cnDeviceId ??= uuid();
    return window.__cnDeviceId;
  }
}

/**
 * Browser location for the room check. Resolves to { latitude, longitude, accuracy } or
 * { error } (denied, unavailable, timed out). Never rejects.
 */
export function getPosition(timeout = 10000) {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve({ error: "This browser can't share its location." });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) =>
        resolve({
          error:
            e.code === 1
              ? "Location access is blocked. Allow location for this site in your browser settings, then try again."
              : "Your location could not be found. Move closer to a window or turn on GPS, then try again.",
        }),
      { enableHighAccuracy: true, timeout, maximumAge: 15000 },
    );
  });
}
