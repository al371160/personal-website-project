import { useRef } from "react";
import { Link } from "react-router-dom";
import { optimizeImage } from "../utils/cloudinary";
import VideoPlayer from "./VideoPlayer";

// Cards are a third of the page (~500px); 2x covers retina, and phones show one full-width column.
const CARD_WIDTH = 1200;
const PREVIEW_SECONDS = 8;

export default function GalleryCard({ slug, title, hero, note, featured = false, comingSoon = false, titleOnHover = false, onOpen }) {
  const videoRef = useRef(null);
  const isVideo = hero?.type === "video";
  // titleOnHover: only the picture, with the title over it while pointed at
  const featuredClass = `${featured ? " gallery-card--featured" : ""}${titleOnHover ? " gallery-card--bare" : ""}`;

  // Unfinished projects: not a link; hovering darkens the thumbnail and says so.
  if (comingSoon) {
    return (
      <div
        className={`gallery-card gallery-card--soon${featuredClass}`}
        aria-label={`${title} (coming soon)`}
      >
        <div className={`gallery-media${hero ? "" : " gallery-media--placeholder"}`}>
          {hero && !isVideo && <img src={optimizeImage(hero.src, CARD_WIDTH)} alt="" />}
          {hero && isVideo && (
            <VideoPlayer src={hero.src} width={CARD_WIDTH} duration={PREVIEW_SECONDS} mode="hover" title={title} />
          )}
          <span className="gallery-soon-overlay" aria-hidden="true">
            {titleOnHover ? `${title}, coming soon` : "Coming soon!"}
          </span>
        </div>
        {!titleOnHover && (
          <div className="gallery-meta">
            <span className="gallery-title">{title}</span>
          </div>
        )}
      </div>
    );
  }

  // with onOpen, a button; otherwise a link to the project's page
  const Card = onOpen ? "button" : Link;

  return (
    <Card
      {...(onOpen ? { type: "button", onClick: onOpen } : { to: `/work/${slug}` })}
      className={`gallery-card${featuredClass}`}
      onMouseEnter={isVideo ? () => videoRef.current?.play() : undefined}
      onMouseLeave={isVideo ? () => videoRef.current?.pause() : undefined}
    >
      <div className="gallery-media">
        {isVideo ? (
          <VideoPlayer
            ref={videoRef}
            src={hero.src}
            width={CARD_WIDTH}
            duration={PREVIEW_SECONDS}
            mode="hover"
            title={title}
          />
        ) : (
          <img src={optimizeImage(hero?.src, CARD_WIDTH)} alt={title} loading={onOpen ? "lazy" : undefined} onLoad={onOpen && ((event) => { event.target.dataset.loaded = "true"; })} />
        )}
      </div>
      <div className="gallery-meta">
        <span className="gallery-title">{title}</span>
      </div>
      {note && <p className="gallery-note">{note}</p>}
    </Card>
  );
}
