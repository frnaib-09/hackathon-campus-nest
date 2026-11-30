// Mock data for the frontend-only phase.
// Replace with API calls (NEXT_PUBLIC_API_URL) once the Laravel backend is ready.

export const BUILDINGS = ["Science Block", "Engineering Hall", "Central Library", "Business School"];

export const TIME_SLOTS = [
  { id: "08", label: "08:00 – 10:00" },
  { id: "10", label: "10:00 – 12:00" },
  { id: "12", label: "12:00 – 14:00" },
  { id: "14", label: "14:00 – 16:00" },
  { id: "16", label: "16:00 – 18:00" },
];

export const FEATURES = [
  { id: "projector", label: "Projector" },
  { id: "whiteboard", label: "Whiteboard" },
  { id: "video", label: "Video conferencing" },
  { id: "accessible", label: "Wheelchair access" },
];

export const ROOMS = [
  { id: "SB-101", name: "SB-101", type: "Lecture hall", building: "Science Block", floor: 1, capacity: 120, features: ["projector", "accessible"], booked: ["08", "10", "14"] },
  { id: "SB-204", name: "SB-204", type: "Seminar room", building: "Science Block", floor: 2, capacity: 35, features: ["projector", "whiteboard"], booked: ["12"] },
  { id: "SB-Lab3", name: "Chem Lab 3", type: "Laboratory", building: "Science Block", floor: 3, capacity: 24, features: ["whiteboard", "accessible"], booked: ["08", "16"] },
  { id: "EH-G02", name: "EH-G02", type: "Lecture hall", building: "Engineering Hall", floor: 0, capacity: 200, features: ["projector", "video", "accessible"], booked: ["10", "12"] },
  { id: "EH-310", name: "EH-310", type: "Computer lab", building: "Engineering Hall", floor: 3, capacity: 40, features: ["projector", "whiteboard"], booked: ["14", "16"] },
  { id: "EH-415", name: "Design Studio", type: "Studio", building: "Engineering Hall", floor: 4, capacity: 18, features: ["whiteboard", "video"], booked: [] },
  { id: "CL-S1", name: "Study Pod S1", type: "Group study", building: "Central Library", floor: 1, capacity: 6, features: ["whiteboard", "accessible"], booked: ["10", "12", "14"] },
  { id: "CL-S4", name: "Study Pod S4", type: "Group study", building: "Central Library", floor: 2, capacity: 8, features: ["whiteboard", "video"], booked: ["16"] },
  { id: "CL-Conf", name: "Library Conference", type: "Meeting room", building: "Central Library", floor: 3, capacity: 20, features: ["projector", "video", "accessible"], booked: ["08"] },
  { id: "BS-120", name: "BS-120", type: "Case room", building: "Business School", floor: 1, capacity: 60, features: ["projector", "video", "accessible"], booked: ["10"] },
  { id: "BS-Board", name: "Boardroom", type: "Meeting room", building: "Business School", floor: 2, capacity: 14, features: ["video", "whiteboard"], booked: ["12", "14"] },
];
