import { useEffect, useRef, useState } from "react";
import { Maximize, Minimize } from "lucide-react";

// Below this the embedded app switches to its own phone layout, so it isn't scaled.
const PHONE_WIDTH = 700;

// A live page in an iframe, laid out at `designWidth` and scaled down to fit.
// Shows `poster` until the page posts { type: "embed-ready" }. The frame waits for a
// click or tap, so that it can't trap someone scrolling past. Until then the cursor over
// it is a pill. It lets go after a click elsewhere, or once the page scrolls with the mouse outside it.
export default function EmbedFrame({ src, title, poster, designWidth = 1280 }) {
  const frameRef = useRef(null);
  const iframeRef = useRef(null);
  const tapRef = useRef(null);
  const pillRef = useRef(null);
  const pointerRef = useRef(null);
  const outsideRef = useRef(false);
  const [size, setSize] = useState(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(false);
  const [hover, setHover] = useState(false);
  const [full, setFull] = useState(false);
  const inUse = active || full;
  const scrollRef = useRef(0);

  useEffect(() => {
    const el = frameRef.current;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(el);

    const load = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setNear(true),
      { rootMargin: "1200px 0px" }
    );
    const leave = new IntersectionObserver(([entry]) => !entry.isIntersecting && setActive(false));
    load.observe(el);
    leave.observe(el);
    return () => {
      resize.disconnect();
      load.disconnect();
      leave.disconnect();
    };
  }, []);

  useEffect(() => {
    const onMessage = (event) => {
      if (event.source === iframeRef.current?.contentWindow && event.data?.type === "embed-ready") {
        setReady(true);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // tells the page whether it may take the scroll wheel
  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage({ type: "embed-active", active: inUse }, window.location.origin);
  }, [inUse, ready]);

  useEffect(() => {
    const onScroll = () => {
      if (outsideRef.current) setActive(false);
      placePill();
    };
    // a page inside a frame keeps its pointer events, so only trust ones seen out here
    const onPointerMove = (event) => {
      outsideRef.current = event.pointerType === "mouse" && !frameRef.current.contains(event.target);
    };
    const onPointerDown = (event) => {
      if (!frameRef.current.contains(event.target)) setActive(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [active]);

  useEffect(() => {
    const el = frameRef.current;
    const onChange = () => {
      const isFull = document.fullscreenElement === el;
      setFull(isFull);
      setActive(isFull);
      // the page is laid out in screen heights, so it moves while the demo fills the screen
      if (!isFull) requestAnimationFrame(() => window.scrollTo({ top: scrollRef.current, behavior: "instant" }));
    };
    el.addEventListener("fullscreenchange", onChange);
    return () => el.removeEventListener("fullscreenchange", onChange);
  }, []);

  const enterFull = async () => {
    const el = frameRef.current;
    scrollRef.current = window.scrollY;
    try {
      await el.requestFullscreen();
      return;
    } catch {
      // iPhones only allow videos in full screen, so cover the page instead
    }
    if (!el.showPopover) return;
    el.popover = "manual";
    el.showPopover();
    setFull(true);
    setActive(true);
  };
  const exitFull = () => {
    const el = frameRef.current;
    if (document.fullscreenElement === el) {
      document.exitFullscreen();
      return;
    }
    el.hidePopover();
    el.popover = null;
    setFull(false);
    setActive(false);
  };

  const placePill = () => {
    if (!pointerRef.current || !tapRef.current) return;
    const rect = tapRef.current.getBoundingClientRect();
    pillRef.current.style.left = `${pointerRef.current.x - rect.left}px`;
    pillRef.current.style.top = `${pointerRef.current.y - rect.top}px`;
  };
  const onPointer = (event) => {
    outsideRef.current = false;
    pointerRef.current = { x: event.clientX, y: event.clientY };
    placePill();
    setHover(true);
  };
  const onPointerLeave = () => {
    pointerRef.current = null;
    setHover(false);
  };
  const activate = () => {
    setActive(true);
    iframeRef.current?.focus({ preventScroll: true });
  };

  const scale = size && size.width >= PHONE_WIDTH ? Math.min(1, size.width / designWidth) : 1;

  return (
    <div
      className="embed-frame"
      ref={frameRef}
      data-ready={ready}
      data-active={inUse}
      data-hover={hover}
      data-full={full}
      onPointerEnter={onPointer}
      onPointerMove={onPointer}
      onPointerLeave={onPointerLeave}
    >
      {near && size && (
        <iframe
          ref={iframeRef}
          src={src}
          title={title}
          style={{
            width: size.width / scale,
            height: size.height / scale,
            transform: `scale(${scale})`,
          }}
        />
      )}
      {poster && <img className="embed-poster" src={poster} alt="" />}
      <button type="button" className="embed-tap" ref={tapRef} aria-label={`Use the ${title}`} onClick={activate}>
        <span className="embed-tap-label">Tap here</span>
        <span className="embed-pill" ref={pillRef}>Click to focus</span>
      </button>
      <div className="embed-controls" onPointerEnter={onPointerLeave} onPointerMove={(event) => { event.stopPropagation(); onPointerLeave(); }}>
        <button type="button" onClick={full ? exitFull : enterFull}>
          {full ? <Minimize size={16} aria-hidden="true" /> : <Maximize size={16} aria-hidden="true" />}
          {full ? "Exit full screen" : "Full screen"}
        </button>
        {!full && (
          <button type="button" className="embed-done" onClick={() => setActive(false)}>
            Done
          </button>
        )}
      </div>
    </div>
  );
}
