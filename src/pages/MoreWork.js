import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Lightbox from "../components/Lightbox";
import ProjectGallery from "../components/ProjectGallery";
import { moreWorkProjects } from "../data/projects";
import { waitForMedia } from "../utils/waitForMedia";

const PROJECTS = moreWorkProjects();

// The projects that are not on the Projects page, then everything in the Notion database, newest first.
// Pictures only. A project opens its page; a Notion piece opens over this one.
export default function MoreWork({ onReady, onProgress }) {
  const pageRef = useRef(null);
  const [pieces, setPieces] = useState([]);
  const [opened, setOpened] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const finish = () => { if (!cancelled) { onProgress?.(100); onReady?.(); } };
    waitForMedia(pageRef.current, (p) => { if (!cancelled) onProgress?.(p); }).then(finish);
    const timeout = setTimeout(finish, 15000);
    return () => { cancelled = true; clearTimeout(timeout); };
  }, [onReady, onProgress]);

  // The page doesn't wait for Notion; if it can't be reached, the projects are still here.
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/playground", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(response.statusText))))
      .then(setPieces)
      .catch((error) => { if (error.name !== "AbortError") console.warn("Couldn't load work from Notion:", error.message); });
    return () => controller.abort();
  }, []);

  const cards = useMemo(() => [
    ...PROJECTS,
    ...pieces.filter((piece) => piece.files?.length).map((piece) => {
      const cover = piece.files.find((file) => file.type === "image") ?? piece.files[0];
      return {
        slug: piece.id,
        title: piece.title.trim(),
        thumbnail: { type: cover.type, src: cover.url },
        onOpen: () => setOpened(piece),
      };
    }),
  ], [pieces]);

  return (
    <main className="page more-work" ref={pageRef}>
      <h1>More Work</h1>
      <ProjectGallery projects={cards} titlesOnHover />
      {opened && createPortal(<Lightbox item={opened} onClose={() => setOpened(null)} />, document.body)}
    </main>
  );
}
