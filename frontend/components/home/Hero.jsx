import Icon from "../Icon";

// Static preview of a day's schedule (08:00–18:00). left/width are % of the day.
const SCHEDULE = [
  { room: "EH-G02", seats: 200, blocks: [{ l: 20, w: 40, kind: "booked" }] },
  { room: "EH-310", seats: 40, blocks: [{ l: 0, w: 20, kind: "booked" }, { l: 60, w: 40, kind: "booked" }] },
  { room: "EH-415", seats: 18, blocks: [{ l: 40, w: 20, kind: "mine" }] },
  { room: "SB-204", seats: 35, blocks: [{ l: 40, w: 20, kind: "booked" }, { l: 80, w: 20, kind: "booked" }] },
  { room: "CL-S4", seats: 8, blocks: [{ l: 10, w: 30, kind: "booked" }] },
];

const HOURS = ["08", "10", "12", "14", "16", "18"];

const blockClass = {
  booked: "bg-navy-900",
  mine: "bg-brand-500",
};

export default function Hero() {
  return (
    <section className="relative overflow-hidden pt-32 pb-20 lg:pt-40 lg:pb-28">
      {/* background */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="bg-dots absolute inset-0 [mask-image:radial-gradient(ellipse_60%_70%_at_30%_40%,#000,transparent)]" />
        <div className="absolute -top-48 -right-48 h-[42rem] w-[42rem] rounded-full bg-brand-50" />
        <div className="absolute -bottom-40 -left-40 h-[26rem] w-[26rem] rounded-full bg-navy-50" />
      </div>

      <div className="mx-auto grid max-w-6xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-2">
        {/* copy */}
        <div>
          <p className="inline-flex animate-rise items-center gap-2 rounded-full border border-navy-100 bg-white px-3.5 py-1.5 text-sm font-medium text-navy-700 shadow-sm">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping-soft rounded-full bg-emerald-500" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Live room availability across campus
          </p>

          <h1 className="mt-6 animate-rise text-[2.75rem] leading-[1.08] font-extrabold tracking-tight text-navy-900 [animation-delay:100ms] sm:text-6xl">
            Book any campus room in{" "}
            <span className="relative inline-block text-brand-500">
              under a minute
              <svg viewBox="0 0 300 16" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-3 w-full" aria-hidden="true">
                <path d="M2 12 C 80 2, 200 2, 298 10" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" className="origin-left animate-grow [animation-delay:700ms]" />
              </svg>
            </span>
            .
          </h1>

          <p className="mt-7 max-w-xl animate-rise text-lg leading-relaxed text-navy-600 [animation-delay:200ms]">
            Lecture halls, labs, seminar rooms and study pods: see what&apos;s free right now, book it instantly
            and never walk into a double booking again.
          </p>

          <div className="mt-9 flex animate-rise flex-wrap gap-3 [animation-delay:300ms]">
            <a
              href="#finder"
              className="group inline-flex items-center gap-2 rounded-full bg-brand-500 px-7 py-3.5 font-semibold text-white shadow-lg shadow-brand-500/30 transition-all hover:-translate-y-0.5 hover:bg-brand-600"
            >
              Find a free room
              <Icon name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </a>
            <a
              href="#how"
              className="inline-flex items-center rounded-full border-2 border-navy-900 bg-white px-7 py-3 font-semibold text-navy-900 transition-colors hover:bg-navy-900 hover:text-white"
            >
              See how it works
            </a>
          </div>

          <ul className="mt-10 flex animate-rise flex-wrap gap-x-6 gap-y-3 text-[15px] font-medium whitespace-nowrap text-navy-700 [animation-delay:400ms]">
            {["No double bookings", "Auto-release no-shows", "Approvals in hours"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-600">
                  <Icon name="check" className="h-3.5 w-3.5" />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* schedule preview */}
        <div className="relative animate-rise [animation-delay:250ms]">
          <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-[0_30px_80px_-20px_rgb(0_32_72/0.25)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-navy-400">Engineering Hall</p>
                <p className="text-lg font-bold text-navy-900">Today&apos;s schedule</p>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">3 rooms free now</span>
            </div>

            <div className="mt-6 grid grid-cols-[4.5rem_1fr] gap-x-3">
              <div />
              <div className="flex justify-between text-[11px] font-medium text-navy-300">
                {HOURS.map((h) => (
                  <span key={h}>{h}:00</span>
                ))}
              </div>
            </div>

            <ul className="mt-2 space-y-3">
              {SCHEDULE.map((row, r) => (
                <li key={row.room} className="grid grid-cols-[4.5rem_1fr] items-center gap-x-3">
                  <div>
                    <p className="text-sm font-semibold text-navy-900">{row.room}</p>
                    <p className="text-[11px] text-navy-400">{row.seats} seats</p>
                  </div>
                  <div className="relative h-9 rounded-lg bg-navy-50">
                    {row.blocks.map((b, i) => (
                      <span
                        key={i}
                        style={{ left: `${b.l}%`, width: `${b.w}%`, animationDelay: `${500 + r * 120}ms` }}
                        className={`absolute inset-y-1 origin-left animate-grow rounded-md ${blockClass[b.kind]}`}
                      />
                    ))}
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-6 flex flex-wrap gap-4 border-t border-navy-100 pt-4 text-xs font-medium text-navy-600">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-navy-900" /> Booked</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> Your booking</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-navy-100 ring-1 ring-navy-200" /> Free</span>
            </div>
          </div>

          {/* floating notices */}
          <div className="absolute -top-7 -left-6 hidden animate-float items-center gap-3 rounded-2xl border border-navy-100 bg-white px-4 py-3 shadow-xl shadow-navy-900/10 sm:flex">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-navy-900 text-white">
              <Icon name="qr" className="h-4.5 w-4.5" />
            </span>
            <div className="text-sm">
              <p className="font-semibold text-navy-900">Checked in · EH-415</p>
              <p className="text-xs text-navy-400">QR scan at 12:02</p>
            </div>
          </div>
          <div className="absolute -right-4 -bottom-8 hidden animate-float-late items-center gap-3 rounded-2xl border border-navy-100 bg-white px-4 py-3 shadow-xl shadow-navy-900/10 sm:flex">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-white">
              <Icon name="bell" className="h-4.5 w-4.5" />
            </span>
            <div className="text-sm">
              <p className="font-semibold text-navy-900">CL-S4 released</p>
              <p className="text-xs text-navy-400">No check-in after 15 min</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
