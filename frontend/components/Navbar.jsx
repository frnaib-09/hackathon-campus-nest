"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Icon from "./Icon";
import NavAuth, { MobileNavAuth } from "./auth/NavAuth";

const LINKS = [
  { href: "#finder", label: "Find a room" },
  { href: "#problems", label: "Why Campus Nest" },
  { href: "#how", label: "How it works" },
  { href: "#roles", label: "Who it's for" },
  { href: "#faq", label: "FAQ" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const headerRef = useRef(null);
  const barRef = useRef(null);

  // Shadow after scrolling + reading progress bar, written straight to the DOM (no re-renders).
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (barRef.current) barRef.current.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
      if (headerRef.current) headerRef.current.dataset.scrolled = String(window.scrollY > 10);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <header
      ref={headerRef}
      className="fixed inset-x-0 top-0 z-50 border-b border-transparent bg-white transition-[box-shadow,border-color] duration-300 data-[scrolled=true]:border-navy-100 data-[scrolled=true]:shadow-[0_4px_24px_-8px_rgb(0_32_72/0.15)]"
    >
      <nav className="mx-auto flex h-24 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#" aria-label="Campus Nest Booking home" className="shrink-0">
          {/* width/height are required for a string src; they set the aspect ratio, CSS sets the display size */}
          <Image src="/images/logo.png" alt="Campus Nest Booking" width={807} height={309} priority className="h-20 w-auto" />
        </a>

        <ul className="hidden items-center gap-7 text-[15px] font-medium text-navy-700 lg:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="relative py-1 transition-colors hover:text-brand-600 after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-brand-500 after:transition-transform hover:after:scale-x-100">
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <NavAuth />
          <button
            type="button"
            className="rounded-lg p-2 text-navy-900 transition-colors hover:bg-navy-50 lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name={open ? "close" : "menu"} className="h-6 w-6" />
          </button>
        </div>
      </nav>

      {/* Always rendered so it can slide open/closed (grid-rows 0fr → 1fr) instead of popping in. */}
      <div
        id="mobile-menu"
        inert={!open}
        className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] lg:hidden ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <ul
            className={`border-t border-navy-100 bg-white px-4 py-3 transition-opacity duration-300 ${
              open ? "opacity-100" : "opacity-0"
            }`}
          >
            {LINKS.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-3 py-2.5 font-medium text-navy-800 transition-colors hover:bg-navy-50 hover:text-brand-600"
                >
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <MobileNavAuth onNavigate={() => setOpen(false)} />
            </li>
          </ul>
        </div>
      </div>

      <div ref={barRef} className="absolute inset-x-0 -bottom-px h-0.75 origin-left scale-x-0 bg-brand-500" />
    </header>
  );
}
