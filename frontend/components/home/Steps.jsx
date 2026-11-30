import Icon from "../Icon";
import Reveal from "../Reveal";
import SectionHeading from "./SectionHeading";

const STEPS = [
  { icon: "search", title: "Search", text: "Pick a time, then filter by building, group size and the equipment you need." },
  { icon: "calendar", title: "Book", text: "Reserve in one click. Special rooms go to the right approver automatically." },
  { icon: "qr", title: "Check in", text: "Students scan the QR code on the door and the teacher sees attendance instantly." },
];

const EXTRAS = [
  ["users", "Rooms filtered by group size"],
  ["calendar", "Weekly calendar view"],
  ["chart", "Admin usage dashboard"],
  ["shield", "Role-based access"],
];

export default function Steps() {
  return (
    <section id="how" className="relative overflow-hidden bg-navy-900 py-24 text-white sm:py-28">
      <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full border-[48px] border-white/[0.04]" />
      <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full border-[48px] border-brand-500/10" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading dark center eyebrow="How it works" title="From search to seat in three steps." />

        <ol className="relative mt-16 grid gap-6 md:grid-cols-3">
          <div className="absolute top-10 right-[17%] left-[17%] hidden border-t-2 border-dashed border-white/20 md:block" />
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 180} className="relative rounded-2xl bg-white/[0.06] p-7 text-center ring-1 ring-white/10 transition-colors hover:bg-white/[0.09]">
              <span className="relative mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-500 text-white shadow-lg shadow-brand-500/30">
                <Icon name={s.icon} className="h-6 w-6" />
                <span className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full bg-white text-xs font-bold text-navy-900">
                  {i + 1}
                </span>
              </span>
              <h3 className="mt-5 text-xl font-bold">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-navy-200">{s.text}</p>
            </Reveal>
          ))}
        </ol>

        <Reveal className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {EXTRAS.map(([icon, label]) => (
            <div key={label} className="flex items-center gap-3 rounded-xl border border-white/10 px-4 py-3 text-[15px] text-navy-100">
              <Icon name={icon} className="h-5 w-5 shrink-0 text-brand-400" />
              {label}
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
