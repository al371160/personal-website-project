import { useEffect, useLayoutEffect, useRef } from "react";
import ProjectGallery from "../components/ProjectGallery";
import KeyboardLinks from "../components/KeyboardLinks";
import { COLLECTIONS, collectionProjects } from "../data/projects";
import { waitForMedia } from "../utils/waitForMedia";

export default function Collection({ name, onReady, onProgress }) {
  const pageRef = useRef(null);
  const collection = COLLECTIONS[name];
  const projects = collectionProjects(name);
  const theme = collection?.theme;

  // Set on <html> so the header, loader and page background are themed too.
  useLayoutEffect(() => {
    if (!theme) return undefined;
    document.documentElement.dataset.theme = theme;
    return () => { delete document.documentElement.dataset.theme; };
  }, [theme]);

  useEffect(() => {
    let cancelled = false;
    const container = pageRef.current;
    if (!container) { onProgress?.(100); onReady?.(); return; }

    waitForMedia(container, (p) => { if (!cancelled) onProgress?.(p); })
      .then(() => { if (!cancelled) onReady?.(); });

    const timeout = setTimeout(() => {
      if (!cancelled) { onProgress?.(100); onReady?.(); }
    }, 15000);

    return () => { cancelled = true; clearTimeout(timeout); };
  }, [name, onReady, onProgress]);

  if (!collection) {
    return <p>Collection not found.</p>;
  }

  const links = collection.links || [];
  const lead = collection.lead ? projects[0] : null;
  const rest = lead ? projects.slice(1) : projects;

  return (
    <main className="page" ref={pageRef}>
      {(collection.intro || links.length > 0) && (
        <section className="home-intro">
          <div className="intro-col intro-col--main">
            {collection.intro && (
              <p className="intro-copy">
                {[collection.intro].flat().map((line) => (
                  <span className="intro-line" key={line}>{line} </span>
                ))}
              </p>
            )}
            {collection.keyboard && (
              <div className="intro-keyboard"><KeyboardLinks links={collection.keyboard} /></div>
            )}
            {collection.description && <p className="intro-description">{collection.description}</p>}

            {links.length > 0 && (
              <div className="intro-links">
                <ul className="intro-list">
                  {links.map((item) => (
                    <li key={item.label}>
                      <a href={item.href} target="_blank" rel="noreferrer">{item.label}</a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="archive-section">
        {lead && <ProjectGallery projects={[lead]} columns={1} notes={collection.notes} />}
        <ProjectGallery projects={rest} columns={collection.columns} maxColumns={collection.maxColumns} notes={collection.notes} />
      </section>
    </main>
  );
}
