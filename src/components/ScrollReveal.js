import { useEffect, useLayoutEffect, useRef, useState } from "react";
import EmbedFrame from "./EmbedFrame";

// Share of the scroll at which each step starts and ends.
const STEPS = {
  line: [0, 0.07],
  rise: [0.05, 0.24],
  pan: [0.3, 0.55],
  blurOut: [0.6, 0.72],
  focus: [0.66, 0.82],
};
// How long the motion takes to catch up with the scroll position.
const SMOOTHING_MS = 110;

const clamp = (value) => Math.min(1, Math.max(0, value));
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const step = (progress, [start, end], ease) => ease(clamp((progress - start) / (end - start)));

// Content block `{ type: "reveal", before, after, beforeLine, afterLine, caption }`.
// Pins to the screen while the old screenshot slides up, pans down its full length and
// blurs away, then the live redesign comes into focus in the same place.
export default function ScrollReveal({ before, after, beforeLine, afterLine, caption }) {
  const trackRef = useRef(null);
  const groupRef = useRef(null);
  const beforeLineRef = useRef(null);
  const afterLineRef = useRef(null);
  const plateRef = useRef(null);
  const beforeRef = useRef(null);
  const imageRef = useRef(null);
  const afterRef = useRef(null);
  const [live, setLive] = useState(false);
  const [still, setStill] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setStill(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  // a layout effect, so the observer is gone before the refs it reads are cleared
  useLayoutEffect(() => {
    if (still) return undefined;
    let raf = 0;
    let last = 0;
    let current = null;

    const target = () => {
      const rect = trackRef.current.getBoundingClientRect();
      return clamp(-rect.top / (rect.height - window.innerHeight));
    };

    const draw = (p) => {
      // full screen changes the window's size, which would scroll the demo away
      if (afterRef.current.querySelector('[data-full="true"]') || afterRef.current.contains(document.fullscreenElement)) return;
      const rise = step(p, STEPS.rise, easeOut);
      const out = step(p, STEPS.blurOut, easeInOut);
      const focus = step(p, STEPS.focus, easeOut);
      const plate = plateRef.current;
      const overflow = Math.max(0, imageRef.current.offsetHeight - plate.offsetHeight);

      // the line waits in the middle of the screen until the screenshot joins it
      groupRef.current.style.transform = `translate3d(0, ${(1 - rise) * plate.offsetHeight * 0.45}px, 0)`;
      beforeLineRef.current.style.opacity = step(p, STEPS.line, easeOut) * (1 - out);
      afterLineRef.current.style.opacity = focus;
      beforeRef.current.style.opacity = Math.min(1, rise * 4) * (1 - out);
      beforeRef.current.style.transform = `translate3d(0, ${(1 - rise) * 62}vh, 0)`;
      beforeRef.current.style.filter = out ? `blur(${out * 14}px)` : "none";
      imageRef.current.style.transform = `translate3d(0, ${-overflow * step(p, STEPS.pan, easeInOut)}px, 0)`;
      afterRef.current.style.opacity = focus;
      afterRef.current.style.transform = focus < 1 ? `scale(${0.86 + focus * 0.14})` : "none";
      afterRef.current.style.filter = focus < 1 ? `blur(${(1 - focus) * 16}px)` : "none";
      setLive(focus > 0.95);
    };

    const tick = (now) => {
      const goal = target();
      const elapsed = last ? Math.min(64, now - last) : 16;
      last = now;
      current += (goal - current) * (1 - Math.exp(-elapsed / SMOOTHING_MS));
      if (Math.abs(goal - current) < 0.0004) current = goal;
      draw(current);
      raf = current === goal ? 0 : requestAnimationFrame(tick);
      if (!raf) last = 0;
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    current = target();
    draw(current);
    const resize = new ResizeObserver(() => draw(current));
    resize.observe(plateRef.current);
    resize.observe(imageRef.current);
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("resize", wake);
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      window.removeEventListener("scroll", wake);
      window.removeEventListener("resize", wake);
    };
  }, [still]);

  if (still) {
    return (
      <figure className="detail-block reveal-still">
        <p className="reveal-line">{beforeLine}</p>
        <div className="reveal-plate" tabIndex={0} role="group" aria-label={before.alt}>
          <img src={before.src} alt={before.alt} />
        </div>
        <p className="reveal-line">{afterLine}</p>
        <div className="reveal-plate">
          <EmbedFrame {...after} />
        </div>
        {caption && <figcaption>{caption}</figcaption>}
      </figure>
    );
  }

  return (
    <figure className="detail-block reveal-track" ref={trackRef}>
      <div className="reveal-stage">
        <div className="reveal-group" ref={groupRef}>
          <div className="reveal-lines">
            <p className="reveal-line" ref={beforeLineRef}>{beforeLine}</p>
            <p className="reveal-line" ref={afterLineRef}>{afterLine}</p>
          </div>
          <div className="reveal-plate" ref={plateRef}>
            <div className="reveal-shot" ref={beforeRef}>
              <img ref={imageRef} src={before.src} alt={before.alt} />
            </div>
            <div className="reveal-shot" ref={afterRef} inert={!live}>
              <EmbedFrame {...after} />
            </div>
          </div>
          {caption && <figcaption style={{ opacity: live ? 1 : 0 }}>{caption}</figcaption>}
        </div>
      </div>
    </figure>
  );
}
