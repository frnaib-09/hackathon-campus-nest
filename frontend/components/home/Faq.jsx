"use client";

import { useState } from "react";
import Icon from "../Icon";
import Reveal from "../Reveal";
import SectionHeading from "./SectionHeading";

const FAQS = [
  {
    q: "What happens if I don't check in?",
    a: "If nobody scans the room's QR code within 15 minutes of the start time, the booking is released so someone else can use the room.",
  },
  {
    q: "Can students book lecture halls?",
    a: "Every request (from students and teachers) goes to an administrator, who approves or rejects it online. While you wait, the time is held for you so nobody else can take it.",
  },
  {
    q: "Can I book any time, or only fixed slots?",
    a: "Any time you like: pick your own start and end (from 15 minutes up to 12 hours). Tell us how many people are coming and you only see rooms big enough for your group.",
  },
  {
    q: "How do I know a room has the equipment I need?",
    a: "Every room lists its capacity, projector, whiteboard, video-conferencing and accessibility details, and you can filter by them.",
  },
];

export default function Faq() {
  // Native <details> can't animate open/close, so each item is a button + a grid-rows panel (0fr → 1fr).
  const [open, setOpen] = useState(() => new Set());

  const toggle = (i) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <section id="faq" className="bg-navy-50 py-24 sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
        <SectionHeading eyebrow="FAQ" title="Questions people ask." text="The quick answers about how booking works." />

        <Reveal className="space-y-3">
          {FAQS.map((f, i) => {
            const isOpen = open.has(i);
            return (
              <div
                key={f.q}
                className={`rounded-2xl border border-navy-100 bg-white transition-shadow duration-300 ${
                  isOpen ? "shadow-[0_12px_32px_-18px_rgb(0_32_72/0.35)]" : "shadow-none"
                }`}
              >
                <h3>
                  <button
                    type="button"
                    id={`faq-q-${i}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${i}`}
                    onClick={() => toggle(i)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl px-6 py-5 text-left text-lg font-bold text-navy-900 outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25"
                  >
                    {f.q}
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-[transform,background-color,color] duration-300 ${
                        isOpen ? "rotate-45 bg-brand-500 text-white" : "bg-navy-50 text-navy-900"
                      }`}
                    >
                      <Icon name="plus" className="h-4 w-4" />
                    </span>
                  </button>
                </h3>
                <div
                  id={`faq-a-${i}`}
                  role="region"
                  aria-labelledby={`faq-q-${i}`}
                  inert={!isOpen}
                  className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                    isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p
                      className={`px-6 pb-5 leading-relaxed text-navy-600 transition-opacity duration-300 ${
                        isOpen ? "opacity-100" : "opacity-0"
                      }`}
                    >
                      {f.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}
