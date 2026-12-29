import { Component, Suspense, lazy, useCallback, useEffect, useRef } from "react";
import { Link } from "react-router-dom";

// three.js is only downloaded when someone opens this page
const WaterScene = lazy(() => import("../components/water/WaterScene"));

class Fallback extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p className="water-failed">
        This page needs WebGL, which isn't available here. The projects on it are all in <Link to="/case-studies">Case Studies</Link>.
      </p>
    );
  }
}

export default function Water({ onReady, onProgress }) {
  const done = useRef(false);
  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    onProgress?.(100);
    onReady?.();
  }, [onReady, onProgress]);

  // never hold the loader hostage if WebGL is slow
  useEffect(() => {
    onProgress?.(40);
    const timeout = setTimeout(finish, 8000);
    return () => clearTimeout(timeout);
  }, [finish, onProgress]);

  return (
    <main className="page-water">
      <Fallback onFail={finish}>
        <Suspense fallback={null}><WaterScene onFirstFrame={finish} /></Suspense>
      </Fallback>
    </main>
  );
}
