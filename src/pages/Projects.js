import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import ProjectGallery from "../components/ProjectGallery";
import SectionLinks from "../components/SectionLinks";
import { projectSections } from "../data/projects";
import { waitForMedia } from "../utils/waitForMedia";

const SECTIONS = projectSections();
const leftAt = new Map(); // how far down each visit was, so coming back from a project lands there

// The main projects, in sections; the list on the left follows the scroll.
export default function Projects({ onReady, onProgress }) {
  const pageRef = useRef(null);
  const settled = useRef(false); // the page is where it should be; scrolling before that is only loading
  const { key, hash } = useLocation();
  const goingBack = useNavigationType() === "POP";

  useEffect(() => {
    let cancelled = false;
    const finish = () => {
      if (cancelled) return;
      cancelled = true;
      if (goingBack && leftAt.has(key)) window.scrollTo(0, leftAt.get(key));
      else if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
      settled.current = true;
      onProgress?.(100);
      onReady?.();
    };

    // Opened at the top, the first section is enough. Further down, the pictures above
    // have to load too, or they would push the page along afterwards.
    const top = !hash && !(goingBack && leftAt.get(key));
    const waitFor = top ? pageRef.current.querySelector(".projects-section") : pageRef.current;
    waitForMedia(waitFor, (p) => { if (!cancelled) onProgress?.(p); }).then(finish);
    const timeout = setTimeout(finish, 15000);

    return () => { cancelled = true; clearTimeout(timeout); };
  }, [key, hash, goingBack, onReady, onProgress]);

  useLayoutEffect(() => {
    const remember = () => { if (settled.current) leftAt.set(key, window.scrollY); };
    window.addEventListener("scroll", remember, { passive: true });
    return () => { settled.current = false; window.removeEventListener("scroll", remember); };
  }, [key]);

  return (
    <main className="page projects" ref={pageRef}>
      <aside className="projects-sidebar">
        <h1>Projects</h1>
        <SectionLinks sections={SECTIONS} />
      </aside>

      <div className="projects-sections">
        {SECTIONS.map(({ id, title, intro, links = [], columns, projects }) => (
          <section className="projects-section" id={id} key={id} aria-labelledby={`${id}-title`}>
            <h2 id={`${id}-title`}>{title}</h2>
            {intro && <p className="projects-intro">{intro}</p>}
            {links.length > 0 && (
              <ul className="intro-list">
                {links.map(({ label, href }) => (
                  <li key={label}><a href={href} target="_blank" rel="noreferrer">{label}</a></li>
                ))}
              </ul>
            )}
            <ProjectGallery projects={projects} columns={columns} />
          </section>
        ))}
      </div>
    </main>
  );
}
