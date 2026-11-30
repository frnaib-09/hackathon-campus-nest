import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Icon from "@/components/Icon";
import Reveal from "@/components/Reveal";
import Hero from "@/components/home/Hero";
import RoomFinder from "@/components/home/RoomFinder";
import Problems from "@/components/home/Problems";
import Steps from "@/components/home/Steps";
import RoleTabs from "@/components/home/RoleTabs";
import Faq from "@/components/home/Faq";
import SectionHeading from "@/components/home/SectionHeading";

const TICKER = [
  "Lecture halls", "Computer labs", "Seminar rooms", "Study pods", "Meeting rooms",
  "Science Block", "Engineering Hall", "Central Library", "Business School", "Design studios",
];

export default function Home() {
  return (
    <>
      <Navbar />
      <main className="flex-1 overflow-x-clip">
        <Hero />

        {/* ticker */}
        <div className="overflow-hidden border-y border-navy-100 bg-white py-5">
          <div className="flex w-max animate-marquee hover:[animation-play-state:paused]">
            {[...TICKER, ...TICKER].map((t, i) => (
              <span key={i} className="flex items-center gap-8 pr-8 text-lg font-bold whitespace-nowrap text-navy-300">
                {t}
                <span className="h-2 w-2 rotate-45 bg-brand-500" />
              </span>
            ))}
          </div>
        </div>

        {/* finder */}
        <section id="finder" className="bg-navy-50 py-24 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="Find a room"
              title="What's free right now?"
              text="Choose a time and what you need. Free rooms show up first. Try it."
            />
            <Reveal className="mt-10">
              <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" aria-hidden="true" />}>
                <RoomFinder />
              </Suspense>
            </Reveal>
          </div>
        </section>

        <Problems />
        <Steps />

        {/* roles */}
        <section id="roles" className="bg-white py-24 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading center eyebrow="Who it's for" title="Built for everyone on campus." />
            <RoleTabs />
          </div>
        </section>

        <Faq />

        {/* call to action */}
        <section className="bg-white px-4 py-24 sm:px-6">
          <Reveal variant="scale" className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-brand-500 px-8 py-16 text-center sm:px-16">
            <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full border-[40px] border-white/10" />
            <div className="pointer-events-none absolute -right-20 -bottom-28 h-80 w-80 rounded-full bg-brand-600/60" />
            <div className="relative">
              <h2 className="text-3xl font-extrabold tracking-tight text-navy-950 sm:text-5xl">Need a room right now?</h2>
              <p className="mx-auto mt-4 max-w-lg text-lg font-medium text-navy-900">
                Check live availability across every building and book it in one click.
              </p>
              <a
                href="#finder"
                className="group mt-9 inline-flex items-center gap-2 rounded-full bg-navy-900 px-8 py-4 font-semibold text-white shadow-xl shadow-navy-900/25 transition-all hover:-translate-y-0.5 hover:bg-navy-800"
              >
                Find a free room
                <Icon name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </a>
            </div>
          </Reveal>
        </section>
      </main>
      <Footer />
    </>
  );
}
