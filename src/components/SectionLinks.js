import { useEffect, useState } from "react";
import { sectionId } from "../utils/sectionId";

// How far down the screen a section's heading must rise to become the current one.
const CURRENT_AT = 0.4;

// Links to each titled section of a case study, for the sticky sidebar.
// Turned on with `sectionLinks: true` on a project.
export default function SectionLinks({ content }) {
  const sections = content.filter(sectionId);
  const [current, setCurrent] = useState(null);
  const ids = sections.map(sectionId).join(" ");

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
    return () => window.removeEventListener("scroll", update);
  }, [ids]);

  return (
    <nav className="section-links" aria-label="Sections">
      {sections.map((block) => {
        const id = sectionId(block);
        return (
          <a key={id} href={`#${id}`} aria-current={current === id ? "true" : undefined}>
            {block.title}
          </a>
        );
      })}
    </nav>
  );
}
