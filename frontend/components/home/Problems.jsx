import Icon from "../Icon";
import Reveal from "../Reveal";
import SectionHeading from "./SectionHeading";

// The real-world problems this system is designed to solve, and how.
const PROBLEMS = [
  {
    icon: "clash",
    problem: "Double bookings",
    detail: "Two classes or clubs show up to the same room because bookings live in separate spreadsheets.",
    fix: "One shared calendar with conflict checks. A slot can only be booked once.",
  },
  {
    icon: "search",
    problem: "No idea what's free",
    detail: "Students walk building to building hunting for an empty room to study or meet in.",
    fix: "Live availability search by time, building, size and equipment.",
  },
  {
    icon: "ghost",
    problem: "Ghost bookings",
    detail: "Rooms get reserved \"just in case\" and sit empty while others are turned away.",
    fix: "QR check-in at the door. Unclaimed rooms are released after 15 minutes.",
  },
  {
    icon: "mail",
    problem: "Slow, manual approvals",
    detail: "Requests go by email or paper form to a department office and take days to confirm.",
    fix: "Instant booking for everyday rooms and an online approval queue for special spaces.",
  },
  {
    icon: "mismatch",
    problem: "Wrong room for the job",
    detail: "You arrive and there's no projector, no video link or no step-free access.",
    fix: "Every room lists its capacity, equipment and accessibility before you book.",
  },
  {
    icon: "chart",
    problem: "No usage data",
    detail: "Facilities teams can't see which rooms are overused or always empty.",
    fix: "An admin dashboard with pending requests, live bookings and the most-booked rooms.",
  },
];

export default function Problems() {
  return (
    <section id="problems" className="bg-white py-24 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Why Campus Nest"
          title="Six everyday problems. Six fixes."
          text="These are the issues students, lecturers and facilities teams run into most. Every feature exists to solve one of them."
          center
        />

        <div className="mt-14 hidden grid-cols-[1fr_3rem_1fr] px-6 text-sm font-bold tracking-wide text-navy-400 uppercase md:grid">
          <span>The problem today</span>
          <span />
          <span className="text-brand-600">With Campus Nest</span>
        </div>

        <ul className="mt-4 space-y-4">
          {PROBLEMS.map((p, i) => (
            <Reveal
              as="li"
              key={p.problem}
              delay={i * 70}
              className="group grid items-stretch gap-3 rounded-2xl border border-navy-100 bg-white p-3 transition-shadow hover:shadow-[0_16px_40px_-20px_rgb(0_32_72/0.35)] md:grid-cols-[1fr_3rem_1fr]"
            >
              <div className="flex gap-4 rounded-xl bg-navy-50 p-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-navy-900 shadow-sm">
                  <Icon name={p.icon} />
                </span>
                <div>
                  <h3 className="font-bold text-navy-900">{p.problem}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-navy-600">{p.detail}</p>
                </div>
              </div>

              <div className="hidden place-items-center md:grid">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-500 text-white transition-transform duration-300 group-hover:translate-x-1">
                  <Icon name="arrow" className="h-4.5 w-4.5" />
                </span>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-500 text-white">
                  <Icon name="check" className="h-4 w-4" />
                </span>
                <p className="text-[15px] font-medium leading-relaxed text-navy-900">{p.fix}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
