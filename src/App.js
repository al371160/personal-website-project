import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";

import TopBar from "./components/TopBar";
import Footer from "./components/Footer";
import Detail from "./pages/Detail";
import Hobbies from "./pages/Hobbies";
import Playground from "./pages/Playground";
import Collection from "./pages/Collection";
import Tree from "./pages/Tree";
import Water from "./pages/Water";
import "./App.css";

function PageLoader({ isLoading, progress }) {
  return (
    <div className={`loader${isLoading ? " loader-visible" : ""}`}>
      <div className="loader-content">
        <span className="loader-percent">{progress}%</span>
        <div className="loader-bar-track">
          <div className="loader-bar-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </div>
  );
}

function AppContent() {
  const location = useLocation();
  // Readiness is tracked per visit, not per history entry: going back to a
  // previously-ready entry remounts the page, so it has to load again.
  const [visit, setVisit] = useState({ key: location.key, ready: false, progress: 0 });
  if (visit.key !== location.key) {
    setVisit({ key: location.key, ready: false, progress: 0 });
  }

  const current = visit.key === location.key;
  const ready = current && visit.ready;
  const progress = current ? visit.progress : 0;

  // Callbacks are bound to the visit's key so a stale page can't mark a newer visit ready.
  const handleReady = useCallback(() => {
    setVisit((prev) =>
      prev.key !== location.key || prev.ready ? prev : { ...prev, ready: true }
    );
  }, [location.key]);

  const handleProgress = useCallback(
    (p) => {
      setVisit((prev) =>
        prev.key !== location.key || prev.progress === p ? prev : { ...prev, progress: p }
      );
    },
    [location.key]
  );

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <>
      <PageLoader isLoading={!ready} progress={progress} />

      <TopBar />

      <div className={`app ${ready ? "app-ready" : "app-loading"}`}>
        <Routes>
          {/* the old pool home page is still in pages/Home.js, unrouted */}
          <Route path="/" element={<Tree onReady={handleReady} onProgress={handleProgress} />} />
          <Route path="/water" element={<Water onReady={handleReady} onProgress={handleProgress} />} />
          {/* old slug, kept so existing links still land on Pact */}
          <Route path="/work/reimagining-reconnection" element={<Navigate to="/work/pact" replace />} />
          <Route
            path="/work/:slug"
            element={<Detail onReady={handleReady} onProgress={handleProgress} />}
          />
          <Route
            path="/case-studies"
            element={<Collection name="case-studies" onReady={handleReady} onProgress={handleProgress} />}
          />
          <Route
            path="/explorations"
            element={<Collection name="explorations" onReady={handleReady} onProgress={handleProgress} />}
          />
          {/* old section urls */}
          <Route path="/ui" element={<Navigate to="/explorations" replace />} />
          <Route path="/design" element={<Navigate to="/explorations" replace />} />
          <Route
            path="/graphics"
            element={<Collection name="graphics" onReady={handleReady} onProgress={handleProgress} />}
          />
          <Route
            path="/games"
            element={<Collection name="graphics" onReady={handleReady} onProgress={handleProgress} />}
          />
          {/* unlisted: each shared by link with a job application */}
          <Route
            path="/disney"
            element={<Collection name="disney" onReady={handleReady} onProgress={handleProgress} />}
          />
          <Route
            path="/hellorobo"
            element={<Collection name="hellorobo" onReady={handleReady} onProgress={handleProgress} />}
          />
          <Route
            path="/playground"
            element={<Playground onReady={handleReady} onProgress={handleProgress} />}
          />
          <Route
            path="/about"
            element={<Hobbies onReady={handleReady} onProgress={handleProgress} />}
          />
        </Routes>
        <Footer />
      </div>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}