"use client";

import { useEffect, useRef } from "react";

// Fades/slides children in when they scroll into view.
// variant: "up" | "left" | "right" | "scale"
export default function Reveal({ as: Tag = "div", variant = "up", delay = 0, className = "", children, ...rest }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.dataset.shown = "true";
          io.disconnect();
        }
      },
      // Fire when the element's top edge passes 15% up from the bottom of the screen. Don't use a ratio
      // threshold (e.g. 0.15): tall blocks such as the room list stacked in one column on phones can never
      // be 15% visible on a small screen, so they would stay hidden forever.
      { threshold: 0, rootMargin: "0px 0px -15% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      data-reveal={variant}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={className}
      {...rest}
    >
      {children}
    </Tag>
  );
}
