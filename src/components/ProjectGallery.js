import { useEffect, useState } from "react";
import GalleryCard from "./GalleryCard";

// Desktop is three columns, tablets two, phones one. First match wins; 900px matches the intro's breakpoint in App.css.
const COLUMN_QUERIES = [
  { query: "(max-width: 560px)", columns: 1 },
  { query: "(max-width: 900px)", columns: 2 },
];

function getColumnCount() {
  const match = COLUMN_QUERIES.find(({ query }) => window.matchMedia(query).matches);
  return match ? match.columns : 3;
}

function useColumnCount() {
  const [count, setCount] = useState(getColumnCount);

  useEffect(() => {
    const lists = COLUMN_QUERIES.map(({ query }) => window.matchMedia(query));
    const update = () => setCount(getColumnCount());
    lists.forEach((mql) => mql.addEventListener("change", update));
    return () => lists.forEach((mql) => mql.removeEventListener("change", update));
  }, []);

  return count;
}

export default function ProjectGallery({ projects, columns: fixedColumns, maxColumns = 3, notes, titlesOnHover }) {
  const responsiveCount = useColumnCount();
  const columnCount = fixedColumns ?? Math.min(responsiveCount, maxColumns);

  // Round-robin so cards read left-to-right, then down, while each column stacks tightly.
  const columns = Array.from({ length: columnCount }, () => []);
  projects.forEach((project, i) => columns[i % columnCount].push({ project, i }));

  return (
    <div
      className="gallery"
      style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}
    >
      {columns.map((column, c) => (
        <div className="gallery-column" key={c}>
          {column.map(({ project, i }) => (
            <GalleryCard
              key={project.slug}
              slug={project.slug}
              title={project.title}
              hero={project.thumbnail}
              note={notes?.[project.slug]}
              featured={i === 0}
              comingSoon={project.comingSoon}
              titleOnHover={titlesOnHover}
              onOpen={project.onOpen}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
