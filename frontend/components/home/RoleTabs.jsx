"use client";

import { useState } from "react";
import Icon from "../Icon";

const ROLES = [
  {
    id: "students",
    icon: "users",
    label: "Students",
    title: "Find a place to study or meet, fast.",
    text: "No more wandering the library. See every free study pod and group room on campus and grab one before you get there.",
    points: ["Find a study room in seconds", "Book group spaces for projects", "Reminders before your booking", "Check in with your phone"],
  },
  {
    id: "faculty",
    icon: "calendar",
    label: "Faculty & staff",
    title: "Rooms for classes, exams and meetings.",
    text: "Book make-up classes and exam halls without chasing the department office, and set them to repeat every week.",
    points: ["Reserve lecture halls and labs", "Recurring weekly bookings", "Priority over casual bookings", "Equipment listed for every room"],
  },
  {
    id: "admins",
    icon: "shield",
    label: "Administrators",
    title: "Full control and real data.",
    text: "Approve special requests online, block rooms for maintenance and see exactly how your spaces are used.",
    points: ["Approve or reject requests online", "Block rooms for maintenance", "Utilisation and no-show reports", "Manage buildings and rooms"],
  },
];

export default function RoleTabs() {
  const [active, setActive] = useState(ROLES[0].id);
  const role = ROLES.find((r) => r.id === active);

  return (
    <div className="mt-12">
      <div role="tablist" aria-label="User type" className="mx-auto flex w-fit flex-wrap justify-center gap-1 rounded-full bg-navy-50 p-1.5">
        {ROLES.map((r) => (
          <button
            key={r.id}
            role="tab"
            type="button"
            aria-selected={active === r.id}
            onClick={() => setActive(r.id)}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition ${
              active === r.id ? "bg-navy-900 text-white shadow-md" : "text-navy-600 hover:text-navy-900"
            }`}
          >
            <Icon name={r.icon} className="h-4 w-4" />
            {r.label}
          </button>
        ))}
      </div>

      <div key={role.id} role="tabpanel" className="mt-10 grid animate-rise items-center gap-10 rounded-3xl border border-navy-100 bg-white p-8 shadow-[0_24px_60px_-30px_rgb(0_32_72/0.35)] md:grid-cols-2 md:p-12">
        <div>
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-500 text-white">
            <Icon name={role.icon} className="h-7 w-7" />
          </span>
          <h3 className="mt-6 text-2xl font-extrabold text-navy-900 sm:text-3xl">{role.title}</h3>
          <p className="mt-3 text-lg leading-relaxed text-navy-600">{role.text}</p>
        </div>
        <ul className="grid gap-3">
          {role.points.map((pt) => (
            <li key={pt} className="flex items-center gap-3 rounded-xl bg-navy-50 px-5 py-4 font-medium text-navy-900">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-600">
                <Icon name="check" className="h-4 w-4" />
              </span>
              {pt}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
