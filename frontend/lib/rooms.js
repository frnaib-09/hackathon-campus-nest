// Shared labels for room features and booking purposes. Room data itself comes from the API.

export const FEATURES = [
  { id: "projector", label: "Projector" },
  { id: "whiteboard", label: "Whiteboard" },
  { id: "video", label: "Video conferencing" },
  { id: "accessible", label: "Wheelchair access" },
  { id: "computers", label: "Computers" },
  { id: "ac", label: "Air conditioning" },
];

export const FEATURE_LABEL = Object.fromEntries(FEATURES.map((f) => [f.id, f.label]));

// teacherOnly purposes are rejected by the API for students (BookingController::TEACHER_ONLY).
// needsTeacher: the form asks whose class it is (department → teacher select).
export const PURPOSES = [
  { id: "class", label: "Class / lecture", needsTeacher: true },
  { id: "lab", label: "Lab session", teacherOnly: true },
  { id: "exam", label: "Exam", teacherOnly: true },
  { id: "meeting", label: "Meeting" },
  { id: "study_group", label: "Study group" },
  { id: "event", label: "Event / club activity" },
  { id: "other", label: "Other" },
];

export const PURPOSE_LABEL = Object.fromEntries(PURPOSES.map((p) => [p.id, p.label]));

export const STATUS = {
  pending: { label: "Pending review", className: "bg-amber-50 text-amber-800 ring-amber-200", icon: "clock" },
  approved: { label: "Approved", className: "bg-emerald-50 text-emerald-800 ring-emerald-200", icon: "check" },
  rejected: { label: "Rejected", className: "bg-red-50 text-red-700 ring-red-200", icon: "x" },
  cancelled: { label: "Cancelled", className: "bg-navy-100 text-navy-600 ring-navy-200", icon: "x" },
  no_show: { label: "Auto-cancelled (no check-in)", className: "bg-navy-100 text-navy-600 ring-navy-200", icon: "clock" },
  completed: { label: "Completed", className: "bg-navy-50 text-navy-600 ring-navy-200", icon: "check" },
};

/** Approved bookings that already ended show as "completed"; no-shows get their own label. */
export const displayStatus = (b) =>
  b.status === "approved" && b.has_ended ? "completed" : b.status === "cancelled" && b.auto_cancelled ? "no_show" : b.status;

/** Minutes after the start an approved booking waits for a check-in before it is cancelled (API: ATTENDANCE_NO_SHOW_MINUTES). */
export const NO_SHOW_MINUTES = Number(process.env.NEXT_PUBLIC_NO_SHOW_MINUTES) || 15;
