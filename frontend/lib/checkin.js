import { api, readApiError } from "./api";
import { getDeviceId, getPosition } from "./device";

/**
 * Student check-in: sends the QR token (or 6-digit code) with this device's ID and the phone's
 * location. Resolves to { ok: true, data } or { ok: false, message, locationProblem }.
 */
export async function submitCheckIn({ token, code }) {
  const pos = await getPosition();
  const body = {
    device_id: getDeviceId(),
    ...(pos.error ? {} : { latitude: pos.latitude, longitude: pos.longitude, accuracy: pos.accuracy }),
    ...(code ? { code } : { token }),
  };

  try {
    const { data } = await api.post(code ? "/attendance/check-in-code" : "/attendance/check-in", body);
    return { ok: true, data };
  } catch (err) {
    const { message, fields } = readApiError(err);
    const first = fields.token || fields.code || fields.device_id || fields.location || message || "Check-in failed. Please try again.";
    // The server needs a location and the browser couldn't give one: show the browser's reason.
    const text = fields.location && pos.error ? `${fields.location} (${pos.error})` : first;
    return { ok: false, message: text, locationProblem: Boolean(fields.location) };
  }
}
