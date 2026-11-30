import Reveal from "../Reveal";

export default function SectionHeading({ eyebrow, title, text, center = false, dark = false }) {
  return (
    <Reveal className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className={`text-sm font-bold tracking-[0.18em] uppercase ${dark ? "text-brand-400" : "text-brand-600"}`}>
        {eyebrow}
      </p>
      <h2 className={`mt-3 text-3xl font-extrabold tracking-tight sm:text-[2.6rem] sm:leading-tight ${dark ? "text-white" : "text-navy-900"}`}>
        {title}
      </h2>
      {text && <p className={`mt-4 text-lg leading-relaxed ${dark ? "text-navy-200" : "text-navy-600"}`}>{text}</p>}
    </Reveal>
  );
}
