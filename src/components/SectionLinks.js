import { useEffect, useState } from "react";

// How far down the screen a section's heading must rise to become the current one.
const CURRENT_AT = 0.4;

// Links to the sections of a page ([{ id, title }]) for its sticky sidebar; the one on screen is lit.
export default function SectionLinks({ sections }) {
  const [current, setCurrent] = useState(null);
  const ids = sections.map(({ id }) => id).join(" ");

  useEffect(() => {
    const update = () => {
      const passed = ids.split(" ").filter((id) => {
        const el = document.getElementById(id);
        return el && el.getBoundingClientRect().top < window.innerHeight * CURRENT_AT;
      });
      // the last section can be too short to reach that height
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      if (atEnd) passed.push(ids.split(" ").pop());
      setCurrent(passed[passed.length - 1] ?? null);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    const resized = new ResizeObserver(update); // pictures loading move the sections too
    resized.observe(document.body);
    return () => { window.removeEventListener("scroll", update); resized.disconnect(); };
  }, [ids]);

  // Scrolls there itself: following the hash would count as a page change and bring up the loader.
  const goTo = (event, id) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
    window.history.replaceState(window.history.state, "", `#${id}`);
  };

  return (
    <nav className="section-links" aria-label="Sections">
      {sections.map(({ id, title }) => (
        <a key={id} href={`#${id}`} aria-current={current === id ? "true" : undefined} onClick={(event) => goTo(event, id)}>
          {title}
        </a>
      ))}
    </nav>
  );
}
