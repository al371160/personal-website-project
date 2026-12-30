// A ring of pictures turning on the "riding a carousel" branch. Styled in App.css.
export default function CarouselIcon({ pictures }) {
  return (
    <span className="carousel-icon">
      <span className="carousel-ring">
        {pictures.map((src, i) => (
          <img key={src} src={src} alt="" draggable={false} style={{ "--angle": `${(i / pictures.length) * 360}deg` }} />
        ))}
      </span>
    </span>
  );
}
