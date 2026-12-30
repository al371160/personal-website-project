import { useEffect } from "react";
import { Link } from "react-router-dom";

export default function About({ onReady, onProgress }) {
  useEffect(() => { onProgress?.(100); onReady?.(); }, [onReady, onProgress]);

  return (
    <main className="page about">
      <h1>About</h1>
      <div className="about-copy">
        <p>
          I'm Alex, a multidisciplinary designer studying Computer Graphics and Design at the
          University of Pennsylvania. I work across interfaces, games, computer graphics, branding
          and hardware.
        </p>
        <p>
          My best ideas come from “looking at the fish”: asking people questions, and paying
          attention to the answers for longer than feels necessary.
        </p>
        <p>
          Right now I'm building <Link to="/work/saturn">Saturn</Link>, an indie game, in public.
        </p>
        <p>
          I'm happiest <Link to="/water">near or in water</Link>, or <Link to="/playground">riding a carousel</Link>.
        </p>
      </div>
    </main>
  );
}
