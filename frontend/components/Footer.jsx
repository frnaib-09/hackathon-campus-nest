import Image from "next/image";
import Icon from "./Icon";

const DEVELOPER = { name: "Null Pointer", url: "https://foyjurrafee.rf.gd/" };

const COLUMNS = [
  {
    title: "Explore",
    links: [
      { href: "#finder", label: "Find a room" },
      { href: "#problems", label: "Why Campus Nest" },
      { href: "#how", label: "How it works" },
      { href: "#faq", label: "FAQ" },
    ],
  },
  {
    title: "Built for",
    links: [
      { href: "#roles", label: "Students" },
      { href: "#roles", label: "Faculty & staff" },
      { href: "#roles", label: "Administrators" },
    ],
  },
];

const HIGHLIGHTS = [
  ["clock", "Live availability"],
  ["qr", "QR check-in"],
  ["shield", "No double bookings"],
];

// Cache Components forbids `new Date()` during prerender; a cached component computes it at build time.
async function CopyrightYear() {
  "use cache";
  return new Date().getFullYear();
}

export default function Footer() {
  return (
    <footer className="relative overflow-hidden bg-navy-950 text-navy-200">
      {/* brand accent + soft background shapes */}
      <div className="h-1 bg-gradient-to-r from-brand-600 via-brand-400 to-brand-600" />
      <div className="pointer-events-none absolute -top-40 -right-40 h-96 w-96 rounded-full border-[56px] border-white/[0.03]" />
      <div className="pointer-events-none absolute -bottom-48 -left-32 h-96 w-96 rounded-full bg-brand-500/[0.06] blur-2xl" />

      <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pt-16 pb-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.3fr]">
        {/* brand */}
        <div>
          <a href="#" aria-label="Campus Nest Booking home" className="inline-block rounded-2xl bg-white px-4 py-2.5 shadow-lg shadow-black/20 transition-transform hover:-translate-y-0.5">
            <Image src="/images/logo.png" alt="Campus Nest Booking" width={807} height={309} className="h-12 w-auto" />
          </a>
          <p className="mt-5 max-w-xs leading-relaxed text-navy-300">
            The simple way to find and book lecture halls, labs and study rooms across campus.
          </p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {HIGHLIGHTS.map(([icon, label]) => (
              <li key={label} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-navy-200">
                <Icon name={icon} className="h-3.5 w-3.5 text-brand-400" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        {/* link columns */}
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-sm font-bold tracking-[0.16em] text-white uppercase">{col.title}</h2>
            <ul className="mt-5 space-y-3">
              {col.links.map((l) => (
                <li key={l.label}>
                  <a href={l.href} className="group inline-flex items-center gap-2 text-[15px] text-navy-300 transition-colors hover:text-white">
                    <span className="h-px w-0 bg-brand-400 transition-all duration-300 group-hover:w-3" />
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        {/* call to action */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
          <h2 className="text-lg font-bold text-white">Need a room today?</h2>
          <p className="mt-2 text-sm leading-relaxed text-navy-300">See what&apos;s free right now and book it in one click.</p>
          <a
            href="#finder"
            className="group mt-5 inline-flex items-center gap-2 rounded-full bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-brand-500/25 transition-all hover:-translate-y-0.5 hover:bg-brand-600"
          >
            Find a free room
            <Icon name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </a>
        </div>
      </div>

      {/* bottom bar */}
      <div className="relative border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-6 text-sm sm:px-6 md:flex-row md:justify-between">
          <p className="text-navy-400">© <CopyrightYear /> Campus Nest Booking. All rights reserved.</p>

          <p className="flex items-center gap-2 text-navy-400">
            <Icon name="code" className="h-4 w-4 text-brand-400" />
            Designed &amp; developed by
            <a
              href={DEVELOPER.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1 font-semibold text-white transition-colors hover:text-brand-400"
            >
              {DEVELOPER.name}
              <Icon name="external" className="h-3.5 w-3.5 opacity-60 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
            </a>
          </p>

          <a
            href="#"
            aria-label="Back to top"
            className="grid h-10 w-10 place-items-center rounded-full border border-white/15 text-navy-200 transition-all hover:-translate-y-0.5 hover:border-brand-500 hover:bg-brand-500 hover:text-white"
          >
            <Icon name="arrowUp" className="h-4 w-4" />
          </a>
        </div>
      </div>
    </footer>
  );
}
